import "server-only";
import { and, asc, desc, eq, gt, gte, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  closings,
  customers,
  expenses,
  orders,
  payments,
  peelBatches,
  purchases,
  stockAdjustments,
  type Customer,
  type Order,
} from "@/db/schema";
import { orderTotals, peeledCostPerKg } from "./calc";
import { costFromLots, peelStats, takeLots, type Lot } from "./costing";
import {
  shortDate,
  addDays,
  addMonths,
  daysBetween,
  daysInMonth,
  endOfMonth,
  startOfMonth,
  todayIST,
} from "./dates";
import { EARLIER, splitSales } from "./rounds";
import { getSettings, type AppSettings } from "./settings";

export type OrderWithCustomer = Order & { customer: Customer };

export function orderProfit(o: Order) {
  return orderTotals(o);
}

const peeledEq = (lots: Lot[], keep: number): Lot[] => lots.map((l) => ({ ...l, kg: l.kg * keep }));

/** Stock since the last closing, purchase by purchase, oldest first. */
export async function stockLots(s: AppSettings, to = "9999-12-31") {
  const db = await getDb();
  const [last] = await db.select().from(closings).orderBy(desc(closings.toDate)).limit(1);
  const after = last?.toDate ?? "0001-01-01";
  const buys = await db.select().from(purchases).where(and(gt(purchases.date, after), lte(purchases.date, to))).orderBy(asc(purchases.date), asc(purchases.id));
  const adj = await db.select().from(stockAdjustments).where(and(gt(stockAdjustments.date, after), lte(stockAdjustments.date, to)));
  const added = (kind: string) => adj.filter((a) => a.kind === kind && a.kg > 0).reduce((x, a) => x + a.kg, 0);
  const one = (kg: number, value: number): Lot[] => (kg > 0 ? [{ label: "Earlier stock", kg, value }] : []);
  // Stock found by a correction joins the oldest lot: more kg, same money.
  const grow = (lots: Lot[], kg: number): Lot[] => (kg <= 0 ? lots : lots.length ? [{ ...lots[0], kg: lots[0].kg + kg }, ...lots.slice(1)] : one(kg, 0));

  const bought: Lot[] = buys.map((p) => ({ label: `${shortDate(p.date)}${p.mandi ? ` · ${p.mandi}` : ""}`, kg: p.rawKg, value: p.total }));
  let raw = last ? (last.rawLots ?? one(last.closingRawKg, last.closingRawValue)) : [];
  let peeled = last ? (last.peeledLots ?? one(last.closingPeeledKg, last.closingPeeledGarlic)) : [];
  let labour = last?.closingPeeledLabour ?? 0;
  if (last) {
    raw = grow(raw, added("raw"));
    peeled = grow(peeled, added("peeled"));
  } else {
    // Stock you already had before using the app is priced like your first purchase.
    const rate = buys[0]?.rawCostPerKg ?? 0;
    raw = one(added("raw"), added("raw") * rate);
    peeled = one(added("peeled"), added("peeled") * peeledCostPerKg(rate, s.lossPct));
    labour = added("peeled") * s.labourPerKg;
  }
  // Until garlic is weighed, each purchase keeps the loss you typed for it.
  const typedKeep = buys.map((p) => 1 - p.wastagePct / 100);
  return { last: last ?? null, raw, typedKeep, bought, peeled, labour, removed: (kind: string) => -adj.filter((a) => a.kind === kind && a.kg < 0).reduce((x, a) => x + a.kg, 0) };
}

/** Which orders were sold from which purchase, oldest garlic first. */
export async function salesSplit(s: AppSettings, to = "9999-12-31") {
  const db = await getDb();
  const [buys, os, peels, closed, adj, costs] = await Promise.all([
    db.select().from(purchases).where(lte(purchases.date, to)).orderBy(asc(purchases.date), asc(purchases.id)),
    db.select().from(orders).where(lte(orders.date, to)).orderBy(asc(orders.date), asc(orders.id)),
    db.select().from(peelBatches).where(lte(peelBatches.date, to)).orderBy(asc(peelBatches.date), asc(peelBatches.id)),
    db.select().from(closings).orderBy(asc(closings.toDate)),
    db.select().from(stockAdjustments).where(isNull(stockAdjustments.closingId)),
    garlicCosts(s),
  ]);
  const real = 1 - costs.lossPct / 100;
  const fixes = adj.map((a) => ({ date: a.date, kg: a.kind === "raw" ? a.kg * real : a.kg }));
  const split = splitSales({
    lots: buys.map((p) => ({ id: p.id, date: p.date, rawKg: p.rawKg, keep: costs.lossIsReal ? real : 1 - p.wastagePct / 100 })),
    closed: closed.map((c) => ({ to: c.toDate, rawUsedKg: c.rawUsedKg, peeledKg: c.peeledKg, closingPeeledKg: c.closingPeeledKg })),
    sales: os,
    peels: peels.map((b) => ({ id: b.id, date: b.date, kg: b.peeledKg })),
    added: fixes.filter((a) => a.kg > 0),
    removed: fixes.filter((a) => a.kg < 0).map((a) => ({ ...a, kg: -a.kg })),
  });
  return { buys, os, peels, closed, split };
}

/**
 * Packing is typed per purchase. This writes it on every order sold from that garlic,
 * so profit, cash flow and every other screen use the same number.
 * Call it after anything that changes purchases, orders or stock.
 */
export async function syncPacking() {
  const { buys, os, split } = await salesSplit(await getSettings());
  const rate = new Map(buys.map((p) => [p.id, p.packingPerKg ?? 0]));
  rate.set(EARLIER, buys[0]?.packingPerKg ?? 0); // garlic from before the first purchase
  const changed: { id: number; v: number }[] = [];
  for (const o of os) {
    if (o.packingFixed) continue;
    const parts = split.sales.get(o.id) ?? [];
    const kg = parts.reduce((a, x) => a + x.kg, 0);
    const v = kg > 0 ? parts.reduce((a, x) => a + x.kg * (rate.get(x.lot) ?? 0), 0) / kg : 0;
    if (Math.abs(v - o.packingPerKg) > 1e-9) changed.push({ id: o.id, v });
  }
  if (!changed.length) return;
  const db = await getDb();
  const values = sql.join(changed.map((c) => sql`(${c.id}::int, ${c.v}::float8)`), sql`, `);
  await db.execute(sql`update ${orders} set packing_per_kg = v.rate from (values ${values}) as v(id, rate) where ${orders.id} = v.id`);
}

/** Purchases whose packing cost is still to be typed. */
export async function packingToWrite() {
  const db = await getDb();
  return db.select({ id: purchases.id, date: purchases.date, mandi: purchases.mandi }).from(purchases).where(and(isNull(purchases.packingPerKg), lte(purchases.date, todayIST()))).orderBy(asc(purchases.date), asc(purchases.id));
}

/** Everything about the cost of the next order, packing included. */
export async function currentCosts(s: AppSettings) {
  const costs = await garlicCosts(s);
  const { buys, split } = await salesSplit(s);
  const next = buys.find((p) => (split.left.get(p.id) ?? 0) > 0.01) ?? buys.at(-1); // the purchase the next order comes from
  const packing = next?.packingPerKg ?? 0;
  return { ...costs, packing, packingMissing: !!next && next.packingPerKg === null, total: costs.garlic + packing + costs.labour };
}

/**
 * Garlic and labour cost per kg for the next order. The oldest stock goes first; when it ends, the next purchase's rate starts.
 * It is an estimate until the week is closed, because the real loss is only known then.
 */
async function garlicCosts(s: AppSettings) {
  const db = await getDb();
  const stock = await stockLots(s);
  const closed = stock.last;
  const recent = peelStats(await recentBatches());
  const useReal = recent.returned > 0; // old entries never recorded returned garlic
  const lossPct = closed && closed.peeledKg > 0 ? closed.lossPct : ((useReal ? recent.lossPct : null) ?? s.lossPct);
  const ratioPct = closed && closed.ratioPct > 0 ? closed.ratioPct : ((useReal ? recent.ratioPct : null) ?? s.peelRatioPct);
  const lossIsReal = !!(closed && closed.peeledKg > 0) || (useReal && recent.lossPct !== null);
  const keep = 1 - lossPct / 100;
  const all = [...stock.peeled, ...peeledEq(stock.raw, keep), ...stock.bought.map((l, i) => ({ ...l, kg: l.kg * (lossIsReal ? keep : stock.typedKeep[i]) }))].filter((l) => l.kg > 0);
  const [sold] = await db.select({ kg: sql<number>`coalesce(sum(${orders.kg}),0)` }).from(orders).where(gt(orders.date, closed?.toDate ?? "0001-01-01"));
  const [, lots] = takeLots(all, Number(sold.kg) + stock.removed("peeled") + stock.removed("raw") * keep);
  const [lastBuy] = await db.select().from(purchases).orderBy(desc(purchases.date), desc(purchases.id)).limit(1);
  // Nothing left: use the newest purchase.
  const priced = lots.length ? lots : lastBuy ? [{ label: "Last purchase", kg: 0.001, value: 0.001 * peeledCostPerKg(lastBuy.rawCostPerKg, lossIsReal ? lossPct : lastBuy.wastagePct) }] : [];
  const garlic = costFromLots(priced, 1);
  const labour = closed && closed.labourPerKg > 0 ? closed.labourPerKg : s.labourPerKg;
  return {
    garlic,
    labour,
    lots: priced,
    lossPct,
    lossIsReal,
    ratioPct,
    closedTo: closed?.toDate ?? null,
    hasPurchase: !!lastBuy,
  };
}

async function recentBatches() {
  const db = await getDb();
  return db.select().from(peelBatches).orderBy(desc(peelBatches.date), desc(peelBatches.id)).limit(10);
}

export async function stockLevels() {
  const db = await getDb();
  const [p] = await db.select({ raw: sql<number>`coalesce(sum(${purchases.rawKg}),0)` }).from(purchases);
  const [b] = await db
    .select({
      // unpeeled garlic that came back is still in raw stock
      raw: sql<number>`coalesce(sum(${peelBatches.rawKg} - ${peelBatches.returnedKg}),0)`,
      peeled: sql<number>`coalesce(sum(${peelBatches.peeledKg}),0)`,
    })
    .from(peelBatches);
  const [o] = await db.select({ kg: sql<number>`coalesce(sum(${orders.kg}),0)` }).from(orders);
  const adj = await db
    .select({ kind: stockAdjustments.kind, kg: sql<number>`coalesce(sum(${stockAdjustments.kg}),0)` })
    .from(stockAdjustments)
    .groupBy(stockAdjustments.kind);
  const adjRaw = Number(adj.find((a) => a.kind === "raw")?.kg ?? 0);
  const adjPeeled = Number(adj.find((a) => a.kind === "peeled")?.kg ?? 0);

  return {
    raw: Number(p.raw) - Number(b.raw) + adjRaw,
    peeled: Number(b.peeled) - Number(o.kg) + adjPeeled,
  };
}

/** Copies "repeats every month" expenses into each month up to now (done lazily). */
export async function ensureRecurringExpenses() {
  const db = await getDb();
  const today = todayIST();
  const thisMonth = startOfMonth(today);
  const templates = await db
    .select()
    .from(expenses)
    .where(and(eq(expenses.recurring, true), isNull(expenses.recurringSourceId)));
  for (const t of templates) {
    let month = addMonths(t.date, 1);
    let guard = 0;
    while (month <= thisMonth && guard++ < 36) {
      const end = endOfMonth(month);
      const exists = await db
        .select({ id: expenses.id })
        .from(expenses)
        .where(and(eq(expenses.recurringSourceId, t.id), gte(expenses.date, month), lte(expenses.date, end)))
        .limit(1);
      if (exists.length === 0) {
        const day = Math.min(Number(t.date.slice(8, 10)), daysInMonth(month));
        await db.insert(expenses).values({
          date: month.slice(0, 8) + String(day).padStart(2, "0"),
          category: t.category,
          amount: t.amount,
          note: t.note,
          recurring: false,
          recurringSourceId: t.id,
        });
      }
      month = addMonths(month, 1);
    }
  }
}

export async function expensesBetween(from: string, to: string) {
  const db = await getDb();
  return db
    .select()
    .from(expenses)
    .where(and(gte(expenses.date, from), lte(expenses.date, to)))
    .orderBy(asc(expenses.date), asc(expenses.id));
}

export async function ordersBetween(from: string, to: string): Promise<OrderWithCustomer[]> {
  const db = await getDb();
  const rows = await db
    .select({ o: orders, c: customers })
    .from(orders)
    .innerJoin(customers, eq(orders.customerId, customers.id))
    .where(and(gte(orders.date, from), lte(orders.date, to)))
    .orderBy(desc(orders.date), desc(orders.id));
  return rows.map((r) => ({ ...r.o, customer: r.c }));
}

export type PnL = {
  from: string;
  to: string;
  orders: number;
  kg: number;
  sales: number;
  garlic: number;
  packing: number;
  labour: number;
  delivery: number;
  spoilage: number;
  estimated: number; // orders whose cost is not final yet
  fixed: number;
  fixedLabel: string;
  profit: number;
  grossProfit: number; // before rent & bills
  lossOrders: OrderWithCustomer[];
  list: OrderWithCustomer[];
};

/**
 * Profit for a date range. For a full month, rent & bills are the real expenses of that month.
 * For shorter ranges, they are the month's expenses shared out by days.
 */
export async function profitBetween(from: string, to: string): Promise<PnL> {
  const list = await ordersBetween(from, to);
  let kg = 0,
    sales = 0,
    garlic = 0,
    packing = 0,
    labour = 0,
    delivery = 0;
  const lossOrders: OrderWithCustomer[] = [];
  for (const o of list) {
    const t = orderTotals(o);
    kg += o.kg;
    sales += t.sale;
    garlic += t.garlic;
    packing += t.packing;
    labour += t.labour;
    delivery += o.deliveryCost;
    if (t.profit < 0) lossOrders.push(o);
  }
  const fullMonth = from === startOfMonth(from) && to === endOfMonth(from);
  let fixed = 0;
  let fixedLabel = "Rent & bills";
  if (fullMonth) {
    fixed = (await expensesBetween(from, to)).reduce((a, e) => a + e.amount, 0);
  } else {
    // share of each month's expenses for the days in range
    let d = from;
    const monthCache = new Map<string, number>();
    while (d <= to) {
      const m = startOfMonth(d);
      if (!monthCache.has(m)) {
        const total = (await expensesBetween(m, endOfMonth(m))).reduce((a, e) => a + e.amount, 0);
        monthCache.set(m, total);
      }
      fixed += (monthCache.get(m) ?? 0) / daysInMonth(m);
      d = addDays(d, 1);
    }
    fixedLabel = "Rent & bills (share for these days)";
  }
  // Spoiled peeled garlic is booked on the day the week was closed.
  const db = await getDb();
  const [sp] = await db
    .select({ v: sql<number>`coalesce(sum(${closings.spoilageCost}),0)` })
    .from(closings)
    .where(and(gte(closings.toDate, from), lte(closings.toDate, to)));
  const spoilage = Number(sp.v);
  const grossProfit = sales - garlic - packing - labour - delivery - spoilage;
  return {
    from,
    to,
    orders: list.length,
    kg,
    sales,
    garlic,
    packing,
    labour,
    delivery,
    spoilage,
    estimated: list.filter((o) => o.costStatus === "estimate").length,
    fixed,
    fixedLabel,
    grossProfit,
    profit: grossProfit - fixed,
    lossOrders,
    list,
  };
}

/** kg you must sell in a month to cover rent & bills. */
export function noLossKg(p: PnL, fallbackPrice: number, fallbackVarCost: number): number | null {
  const price = p.kg > 0 ? p.sales / p.kg : fallbackPrice;
  const variable = p.kg > 0 ? (p.garlic + p.packing + p.labour + p.delivery + p.spoilage) / p.kg : fallbackVarCost;
  const margin = price - variable;
  if (margin <= 0) return null;
  return p.fixed / margin;
}

/** Sales and profit per week-of-month (1–7, 8–14, ...). */
export function weeklySeries(p: PnL, today?: string) {
  const weeks = [0, 1, 2, 3, 4].map((i) => ({ label: `Week ${i + 1}`, sales: 0, profit: 0 }));
  for (const o of p.list) {
    const i = Math.min(4, Math.floor((Number(o.date.slice(8, 10)) - 1) / 7));
    const t = orderTotals(o);
    weeks[i].sales += t.sale;
    weeks[i].profit += t.profit;
  }
  const dim = daysInMonth(p.from);
  let weekCount = Math.ceil(dim / 7);
  // For the running month, don't show weeks that haven't started yet.
  if (today && today >= p.from && today <= p.to) weekCount = Math.floor((Number(today.slice(8, 10)) - 1) / 7) + 1;
  const fixedPerWeek = (p.fixed / dim) * 7;
  return weeks.slice(0, weekCount).map((w) => ({
    ...w,
    sales: Math.round(w.sales),
    profit: Math.round(w.profit - fixedPerWeek),
  }));
}

export type Freq = "weekly" | "2weeks" | "monthly" | "quiet" | "new";

export type CustomerStat = Customer & {
  orderCount: number;
  kg: number;
  sales: number;
  profit: number;
  firstDate: string | null;
  lastDate: string | null;
  avgGap: number | null;
  freq: Freq;
  nextDue: string | null;
  lateDays: number;
  daysSinceLast: number | null;
  usualKg: number | null;
  usualRate: number | null;
  owes: number;
};

export const FREQ_LABEL: Record<Freq, string> = {
  weekly: "Weekly",
  "2weeks": "Every 2 weeks",
  monthly: "Monthly",
  quiet: "Gone quiet (30+ days)",
  new: "New (1 order)",
};

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Owed per customer: orders not paid at the time, minus later payments. */
export async function amountsOwed(): Promise<Map<number, number>> {
  const db = await getDb();
  const due = await db
    .select({
      customerId: orders.customerId,
      due: sql<number>`coalesce(sum(${orders.kg} * ${orders.rate} + ${orders.deliveryCharge} - ${orders.amountPaid}),0)`,
    })
    .from(orders)
    .groupBy(orders.customerId);
  const paid = await db
    .select({ customerId: payments.customerId, paid: sql<number>`coalesce(sum(${payments.amount}),0)` })
    .from(payments)
    .groupBy(payments.customerId);
  const map = new Map<number, number>();
  for (const d of due) map.set(d.customerId, Number(d.due));
  for (const p of paid) map.set(p.customerId, (map.get(p.customerId) ?? 0) - Number(p.paid));
  for (const [k, v] of map) if (Math.abs(v) < 0.5) map.set(k, 0);
  return map;
}

export async function customerStats(): Promise<CustomerStat[]> {
  const db = await getDb();
  const today = todayIST();
  const all = await db.select().from(customers).orderBy(asc(customers.name));
  const allOrders = await db.select().from(orders).orderBy(asc(orders.date), asc(orders.id));
  const owed = await amountsOwed();
  const byCustomer = new Map<number, Order[]>();
  for (const o of allOrders) {
    const arr = byCustomer.get(o.customerId) ?? [];
    arr.push(o);
    byCustomer.set(o.customerId, arr);
  }
  return all.map((c) => {
    const os = byCustomer.get(c.id) ?? [];
    let kgSum = 0,
      sales = 0,
      profit = 0;
    for (const o of os) {
      const t = orderTotals(o);
      kgSum += o.kg;
      sales += t.sale;
      profit += t.profit;
    }
    const dates = [...new Set(os.map((o) => o.date))].sort();
    const firstDate = dates[0] ?? null;
    const lastDate = dates[dates.length - 1] ?? null;
    const gaps: number[] = [];
    for (let i = 1; i < dates.length; i++) gaps.push(daysBetween(dates[i - 1], dates[i]));
    const avgGap = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;
    const daysSinceLast = lastDate ? daysBetween(lastDate, today) : null;
    let freq: Freq = "new";
    if (daysSinceLast !== null && daysSinceLast > 30) freq = "quiet";
    else if (avgGap !== null) freq = avgGap <= 8 ? "weekly" : avgGap <= 16 ? "2weeks" : "monthly";
    const nextDue = lastDate && avgGap ? addDays(lastDate, avgGap) : null;
    const lateDays = nextDue && nextDue < today ? daysBetween(nextDue, today) : 0;
    const last5 = os.slice(-5);
    return {
      ...c,
      orderCount: os.length,
      kg: kgSum,
      sales,
      profit,
      firstDate,
      lastDate,
      avgGap,
      freq,
      nextDue,
      lateDays,
      daysSinceLast,
      usualKg: median(last5.map((o) => o.kg)),
      usualRate: last5.length ? last5[last5.length - 1].rate : null,
      owes: owed.get(c.id) ?? 0,
    };
  });
}

/** Customers who owe money, with the date of the oldest unpaid order (payments cover oldest first). */
export async function duesList() {
  const db = await getDb();
  const today = todayIST();
  const owed = await amountsOwed();
  const ids = [...owed.entries()].filter(([, v]) => v > 0).map(([k]) => k);
  if (!ids.length) return [];
  const result = [];
  for (const id of ids) {
    const [c] = await db.select().from(customers).where(eq(customers.id, id));
    const os = await db.select().from(orders).where(eq(orders.customerId, id)).orderBy(asc(orders.date), asc(orders.id));
    const [paidRow] = await db
      .select({ paid: sql<number>`coalesce(sum(${payments.amount}),0)` })
      .from(payments)
      .where(eq(payments.customerId, id));
    let pool = Number(paidRow.paid);
    const open: { order: Order; left: number }[] = [];
    for (const o of os) {
      let left = o.kg * o.rate + o.deliveryCharge - o.amountPaid;
      if (left <= 0) continue;
      const use = Math.min(pool, left);
      pool -= use;
      left -= use;
      if (left > 0.5) open.push({ order: o, left });
    }
    const oldest = open[0]?.order.date ?? today;
    result.push({
      customer: c,
      owes: owed.get(id) ?? 0,
      open,
      oldestDate: oldest,
      waitingDays: daysBetween(oldest, today),
    });
  }
  return result.sort((a, b) => b.waitingDays - a.waitingDays);
}

export async function supplierDues() {
  const db = await getDb();
  const rows = await db.select().from(purchases).orderBy(asc(purchases.date));
  return rows.filter((p) => p.total - p.amountPaid > 0.5);
}

export async function nextBillNo(): Promise<number> {
  const db = await getDb();
  const [r] = await db.select({ m: sql<number>`coalesce(max(${orders.billNo}),0)` }).from(orders);
  return Number(r.m) + 1;
}

export async function startMonthOf(d: string) {
  return startOfMonth(d);
}
