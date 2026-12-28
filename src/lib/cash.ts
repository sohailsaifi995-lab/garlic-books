import "server-only";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries, closings, expenses, orders, payments, peelBatches, purchases } from "@/db/schema";
import { cashStatement, type CashParts } from "./costing";
import { addDays, todayIST } from "./dates";
import { currentCosts, duesList, stockLevels, supplierDues } from "./queries";
import type { AppSettings } from "./settings";

const FIRST = "0001-01-01";

async function moves(from: string, to: string): Promise<Omit<CashParts, "opening">> {
  const db = await getDb();
  const total = async (table: typeof cashEntries | typeof orders | typeof payments | typeof purchases | typeof peelBatches | typeof expenses, what: ReturnType<typeof sql>, extra?: ReturnType<typeof eq>) => {
    const [r] = await db.select({ v: sql<number>`coalesce(sum(${what}),0)` }).from(table).where(and(gte(table.date, from), lte(table.date, to), extra));
    return Number(r.v);
  };
  const [o] = await db
    .select({
      got: sql<number>`coalesce(sum(${orders.amountPaid}),0)`,
      packing: sql<number>`coalesce(sum(${orders.kg} * ${orders.packingPerKg}),0)`,
      delivery: sql<number>`coalesce(sum(${orders.deliveryCost}),0)`,
    })
    .from(orders)
    .where(and(gte(orders.date, from), lte(orders.date, to)));
  // If you typed a different labour amount at closing, count the difference too.
  const [extra] = await db
    .select({
      v: sql<number>`coalesce(sum(case when ${closings.labourPaid} > 0 then ${closings.labourPaid} - (select coalesce(sum(b.pay),0) from ${peelBatches} b where b.date between ${closings.fromDate} and ${closings.toDate}) else 0 end),0)`,
    })
    .from(closings)
    .where(and(gte(closings.toDate, from), lte(closings.toDate, to)));
  return {
    putIn: await total(cashEntries, sql`${cashEntries.amount}`, eq(cashEntries.kind, "in")),
    takenOut: await total(cashEntries, sql`${cashEntries.amount}`, eq(cashEntries.kind, "out")),
    collected: Number(o.got) + (await total(payments, sql`${payments.amount}`)),
    garlic: await total(purchases, sql`${purchases.amountPaid}`),
    labour: (await total(peelBatches, sql`${peelBatches.pay}`, eq(peelBatches.paid, true))) + Number(extra.v),
    packing: Number(o.packing),
    delivery: Number(o.delivery),
    expenses: await total(expenses, sql`${expenses.amount}`),
  };
}

export async function cashBetween(from: string, to: string) {
  const before = cashStatement({ opening: 0, ...(await moves(FIRST, addDays(from, -1))) });
  return cashStatement({ opening: before.closing, ...(await moves(from, to)) });
}

/** Where the owner's money is right now. */
export async function moneyNow(s: AppSettings) {
  const all = cashStatement({ opening: 0, ...(await moves(FIRST, todayIST())) });
  const db = await getDb();
  const costs = await currentCosts(s);
  const levels = await stockLevels();
  const [wages] = await db.select({ v: sql<number>`coalesce(sum(${peelBatches.pay}),0)` }).from(peelBatches).where(eq(peelBatches.paid, false));
  const stockKg = Math.max(0, levels.peeled) + Math.max(0, levels.raw);
  const stock = stockKg > 0 ? costs.lots.reduce((a, l) => a + l.value, 0) + Math.max(0, levels.peeled) * costs.labour : 0;
  const owedToYou = (await duesList()).reduce((a, d) => a + d.owes, 0);
  const youOwe = (await supplierDues()).reduce((a, p) => a + p.total - p.amountPaid, 0) + Number(wages.v);
  const invested = all.putIn - all.takenOut;
  const worth = all.closing + stock + owedToYou - youOwe;
  return { cash: all.closing, stock, owedToYou, youOwe, wages: Number(wages.v), worth, invested, putIn: all.putIn, takenOut: all.takenOut, garlicBought: all.garlic, grown: worth - invested };
}
