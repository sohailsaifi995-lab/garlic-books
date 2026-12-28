import "server-only";
import { and, asc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries, closings, customers, expenses, orders, payments, peelBatches, purchases, stockAdjustments } from "@/db/schema";
import { EARLIER, splitSales, type Share } from "./rounds";
import { cashStatement, type CashParts } from "./costing";
import { addDays, shortDate, todayIST } from "./dates";
import { currentCosts, duesList, stockLevels, supplierDues } from "./queries";
import { inr } from "./format";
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

export type Round = {
  id: number; no: number; date: string; to: string; mandi: string; rawKg: number; rate: number;
  total: number; paid: number; // the mandi bill, and how much of it is paid
  soldKg: number; leftKg: number;
  sales: number; collected: number; toCollect: number;
  packing: number; delivery: number; labour: number;
  back: number; // money that came back from this garlic after packing, delivery and labour
  expenses: number; takenOut: number; // money that went out while this was the newest purchase
  net: number; // what this purchase did to your cash
};

/**
 * Cash, purchase by purchase. Sales, packing, delivery and labour follow the garlic they belong to.
 * Expenses and money you took out go to the purchase that was newest on that day.
 * You put in + every net + other = cash remaining.
 */
export async function cashByPurchase(s: AppSettings): Promise<{ rounds: Round[]; other: number }> {
  const db = await getDb();
  const today = todayIST();
  const [buys, os, pays, peels, closed, adj, spent, own, costs] = await Promise.all([
    db.select().from(purchases).where(lte(purchases.date, today)).orderBy(asc(purchases.date), asc(purchases.id)),
    db.select().from(orders).where(lte(orders.date, today)).orderBy(asc(orders.date), asc(orders.id)),
    db.select().from(payments).where(lte(payments.date, today)),
    db.select().from(peelBatches).where(lte(peelBatches.date, today)).orderBy(asc(peelBatches.date), asc(peelBatches.id)),
    db.select().from(closings).orderBy(asc(closings.toDate)),
    db.select().from(stockAdjustments).where(isNull(stockAdjustments.closingId)),
    db.select().from(expenses).where(lte(expenses.date, today)),
    db.select().from(cashEntries).where(and(eq(cashEntries.kind, "out"), lte(cashEntries.date, today))),
    currentCosts(s),
  ]);
  const real = 1 - costs.lossPct / 100;
  const lots = buys.map((p) => ({ id: p.id, date: p.date, rawKg: p.rawKg, keep: costs.lossIsReal ? real : 1 - p.wastagePct / 100 }));
  const fixes = adj.map((a) => ({ date: a.date, kg: a.kind === "raw" ? a.kg * real : a.kg }));
  const split = splitSales({
    lots,
    closed: closed.map((c) => ({ to: c.toDate, rawUsedKg: c.rawUsedKg, peeledKg: c.peeledKg, closingPeeledKg: c.closingPeeledKg })),
    sales: os,
    peels: peels.map((b) => ({ id: b.id, date: b.date, kg: b.peeledKg })),
    added: fixes.filter((a) => a.kg > 0),
    removed: fixes.filter((a) => a.kg < 0).map((a) => ({ ...a, kg: -a.kg })),
  });

  const rounds: Round[] = buys.map((p, i) => ({
    id: p.id, no: i + 1, date: p.date, to: i < buys.length - 1 ? addDays(buys[i + 1].date, -1) : today, mandi: p.mandi, rawKg: p.rawKg, rate: p.rate,
    total: p.total, paid: p.amountPaid, soldKg: 0, leftKg: split.left.get(p.id) ?? 0,
    sales: 0, collected: 0, toCollect: 0, packing: 0, delivery: 0, labour: 0, back: 0, expenses: 0, takenOut: 0, net: 0,
  }));
  let other = 0;
  const byId = new Map(rounds.map((r) => [r.id, r]));
  const onDay = (d: string) => rounds.filter((r) => r.date <= d).at(-1) ?? rounds[0];
  const spread = (parts: Share[] | undefined, f: (r: Round | undefined, part: number, kg: number) => void) => {
    const kg = parts?.reduce((a, x) => a + x.kg, 0) ?? 0;
    if (!parts || kg <= 0) return f(undefined, 1, 0);
    for (const x of parts) f(x.lot === EARLIER ? undefined : byId.get(x.lot), x.kg / kg, x.kg);
  };

  // A customer's later payments cover their oldest bills first.
  const pool = new Map<number, number>();
  for (const p of pays) pool.set(p.customerId, (pool.get(p.customerId) ?? 0) + p.amount);
  for (const o of os) {
    const bill = o.kg * o.rate + o.deliveryCharge;
    const due = Math.max(0, bill - o.amountPaid);
    const later = Math.min(due, pool.get(o.customerId) ?? 0);
    pool.set(o.customerId, (pool.get(o.customerId) ?? 0) - later);
    const got = o.amountPaid + later;
    spread(split.sales.get(o.id), (r, part, kg) => {
      if (!r) return void (other += part * (got - o.kg * o.packingPerKg - o.deliveryCost));
      r.soldKg += kg;
      r.sales += part * bill;
      r.collected += part * got;
      r.toCollect += part * (due - later);
      r.packing += part * o.kg * o.packingPerKg;
      r.delivery += part * o.deliveryCost;
    });
  }
  for (const v of pool.values()) other += v; // paid in advance
  for (const b of peels) if (b.paid) spread(split.labour.get(b.id), (r, part) => (r ? (r.labour += part * b.pay) : (other -= part * b.pay)));
  for (const c of closed) {
    // A different labour amount typed at closing.
    if (c.labourPaid <= 0 || c.toDate > today) continue;
    const extra = c.labourPaid - peels.filter((b) => b.date >= c.fromDate && b.date <= c.toDate).reduce((a, b) => a + b.pay, 0);
    const r = onDay(c.toDate);
    if (r) r.labour += extra;
    else other -= extra;
  }
  for (const [rows, key] of [[spent, "expenses"], [own, "takenOut"]] as const)
    for (const e of rows) {
      const r = onDay(e.date);
      if (r) r[key] += e.amount;
      else other -= e.amount;
    }
  for (const r of rounds) {
    r.back = r.collected - r.packing - r.delivery - r.labour;
    r.net = r.back - r.paid - r.expenses - r.takenOut;
  }
  return { rounds, other };
}

export type OutKind = "Garlic" | "Labour" | "Packing" | "Delivery" | "Expenses" | "Taken out";
export type OutRow = { date: string; kind: OutKind; label: string; note: string; amount: number };

/** Every payment out between two dates, so you can see the day the cash went. */
export async function cashOutBetween(from: string, to: string): Promise<OutRow[]> {
  const db = await getDb();
  const [buys, os, peels, closed, spent, own] = await Promise.all([
    db.select().from(purchases).where(and(gte(purchases.date, from), lte(purchases.date, to))),
    db.select({ o: orders, name: customers.name }).from(orders).innerJoin(customers, eq(customers.id, orders.customerId)).where(and(gte(orders.date, from), lte(orders.date, to))),
    db.select().from(peelBatches),
    db.select().from(closings).where(and(gte(closings.toDate, from), lte(closings.toDate, to))),
    db.select().from(expenses).where(and(gte(expenses.date, from), lte(expenses.date, to))),
    db.select().from(cashEntries).where(and(eq(cashEntries.kind, "out"), gte(cashEntries.date, from), lte(cashEntries.date, to))),
  ]);
  const rows: OutRow[] = [
    ...buys.map((p) => ({ date: p.date, kind: "Garlic" as const, label: `Garlic${p.mandi ? ` from ${p.mandi}` : ""}`, note: `${p.rawKg} kg at ${inr(p.rate)}`, amount: p.amountPaid })),
    ...spent.map((e) => ({ date: e.date, kind: "Expenses" as const, label: e.category, note: e.note, amount: e.amount })),
    ...own.map((e) => ({ date: e.date, kind: "Taken out" as const, label: "You took out", note: e.note, amount: e.amount })),
  ];
  const daily = (kind: OutKind, items: { date: string; amount: number; name: string }[], one: string) => {
    for (const date of new Set(items.map((x) => x.date))) {
      const day = items.filter((x) => x.date === date && x.amount !== 0);
      if (day.length) rows.push({ date, kind, label: kind, note: `${day.length} ${one}${day.length > 1 ? "s" : ""}${kind === "Delivery" ? `: ${day.map((x) => `${x.name} ${inr(x.amount)}`).join(", ")}` : ""}`, amount: day.reduce((a, x) => a + x.amount, 0) });
    }
  };
  daily("Packing", os.map(({ o, name }) => ({ date: o.date, amount: o.kg * o.packingPerKg, name })), "order");
  daily("Delivery", os.map(({ o, name }) => ({ date: o.date, amount: o.deliveryCost, name })), "order");
  daily("Labour", peels.filter((b) => b.paid && b.date >= from && b.date <= to).map((b) => ({ date: b.date, amount: b.pay, name: "" })), "peeling job");
  for (const c of closed) {
    if (c.labourPaid <= 0) continue;
    const extra = c.labourPaid - peels.filter((b) => b.date >= c.fromDate && b.date <= c.toDate).reduce((a, b) => a + b.pay, 0);
    if (Math.abs(extra) > 0.005) rows.push({ date: c.toDate, kind: "Labour", label: "Labour", note: `Changed when closing ${shortDate(c.fromDate)} to ${shortDate(c.toDate)}`, amount: extra });
  }
  return rows.filter((r) => r.amount !== 0).sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
}
