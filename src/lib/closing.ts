import "server-only";
import { and, asc, desc, eq, gte, lte, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { closings, orders, peelBatches, purchases, stockAdjustments } from "@/db/schema";
import { closePeriod, type PeriodInput } from "./costing";
import { addDays, isDate, todayIST } from "./dates";
import type { Lot } from "./costing";
import { stockLots } from "./queries";
import { getSettings } from "./settings";

export async function lastClosing() {
  const db = await getDb();
  const [c] = await db.select().from(closings).orderBy(desc(closings.toDate)).limit(1);
  return c ?? null;
}

/** A closed week is locked, so its profit can't change later. */
export async function lockedMessage(date: string): Promise<string | null> {
  const c = await lastClosing();
  return c && date <= c.toDate ? `The books are closed up to ${c.toDate}. Undo that closing first, or use a later date.` : null;
}

/** First day that has not been closed yet. */
export async function openFrom(): Promise<string | null> {
  const last = await lastClosing();
  if (last) return addDays(last.toDate, 1);
  const db = await getDb();
  const firsts = await Promise.all([
    db.select({ d: purchases.date }).from(purchases).orderBy(asc(purchases.date)).limit(1),
    db.select({ d: peelBatches.date }).from(peelBatches).orderBy(asc(peelBatches.date)).limit(1),
    db.select({ d: orders.date }).from(orders).orderBy(asc(orders.date)).limit(1),
    db.select({ d: stockAdjustments.date }).from(stockAdjustments).orderBy(asc(stockAdjustments.date)).limit(1),
  ]);
  return firsts.flat().map((x) => x.d).sort()[0] ?? null;
}

export type OpenPeriod = Omit<PeriodInput, "closingRawKg" | "closingPeeledKg"> & {
  from: string;
  to: string;
  systemRawKg: number; // what the app thinks is left
  systemPeeledKg: number;
};

/** Everything the app already knows about the open period. Only the two weights are missing. */
export async function openPeriod(to: string): Promise<OpenPeriod | null> {
  const from = await openFrom();
  if (!from || to < from) return null;
  const db = await getDb();
  const stock = await stockLots(await getSettings(), to);
  const [peel] = await db
    .select({
      given: sql<number>`coalesce(sum(${peelBatches.rawKg}),0)`,
      back: sql<number>`coalesce(sum(${peelBatches.returnedKg}),0)`,
      peeled: sql<number>`coalesce(sum(${peelBatches.peeledKg}),0)`,
      pay: sql<number>`coalesce(sum(${peelBatches.pay}),0)`,
    })
    .from(peelBatches)
    .where(and(gte(peelBatches.date, from), lte(peelBatches.date, to)));
  const [sold] = await db
    .select({
      kg: sql<number>`coalesce(sum(${orders.kg}),0)`,
      gKg: sql<number>`coalesce(sum(${orders.kg}) filter (where ${orders.garlicFixed}),0)`,
      gV: sql<number>`coalesce(sum(${orders.kg} * ${orders.garlicCostPerKg}) filter (where ${orders.garlicFixed}),0)`,
      lKg: sql<number>`coalesce(sum(${orders.kg}) filter (where ${orders.labourFixed}),0)`,
      lV: sql<number>`coalesce(sum(${orders.kg} * ${orders.labourPerKg}) filter (where ${orders.labourFixed}),0)`,
    })
    .from(orders)
    .where(and(gte(orders.date, from), lte(orders.date, to)));
  const adj = await db.select().from(stockAdjustments).where(and(gte(stockAdjustments.date, from), lte(stockAdjustments.date, to)));
  const sum = (kind: string, f: (kg: number) => boolean) => adj.filter((a) => a.kind === kind && f(a.kg)).reduce((x, a) => x + a.kg, 0);
  const sales = await db
    .select({ id: orders.id, kg: orders.kg })
    .from(orders)
    .where(and(gte(orders.date, from), lte(orders.date, to), eq(orders.garlicFixed, false)))
    .orderBy(asc(orders.date), asc(orders.id));
  const kgOf = (l: Lot[]) => l.reduce((a, x) => a + x.kg, 0);
  const valueOf = (l: Lot[]) => l.reduce((a, x) => a + x.value, 0);
  const openingRawKg = kgOf(stock.raw);
  const boughtKg = kgOf(stock.bought);
  const openingPeeledKg = kgOf(stock.peeled);
  return {
    from,
    to,
    openingRawKg,
    openingRawValue: valueOf(stock.raw),
    boughtKg,
    boughtValue: valueOf(stock.bought),
    openingPeeledKg,
    openingPeeledGarlic: valueOf(stock.peeled),
    openingPeeledLabour: stock.labour,
    givenKg: Number(peel.given),
    peeledKg: Number(peel.peeled),
    labourPaid: Number(peel.pay),
    soldKg: Number(sold.kg),
    fixedGarlicKg: Number(sold.gKg),
    fixedGarlicValue: Number(sold.gV),
    fixedLabourKg: Number(sold.lKg),
    fixedLabourValue: Number(sold.lV),
    openingRawLots: stock.raw,
    boughtLots: stock.bought,
    openingPeeledLots: stock.peeled,
    sales,
    systemRawKg: openingRawKg + boughtKg - (Number(peel.given) - Number(peel.back)) + sum("raw", (k) => k < 0),
    systemPeeledKg: openingPeeledKg + Number(peel.peeled) - Number(sold.kg) + sum("peeled", (k) => k < 0),
  };
}

/** Closes the open period: works out the real cost, corrects its orders and locks it. */
export async function closeBooks(to: string, closingRawKg: number, closingPeeledKg: number, labourPaid?: number): Promise<{ ok: boolean; message: string }> {
  if (!isDate(to) || to > todayIST()) return { ok: false, message: "Choose a closing date up to today." };
  const open = await openPeriod(to);
  if (!open) return { ok: false, message: "Nothing to close for this date." };
  const p = { ...open, labourPaid: labourPaid ?? open.labourPaid };
  const r = closePeriod({ ...p, closingRawKg, closingPeeledKg });
  if (r.error) return { ok: false, message: r.error };
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [c] = await tx
      .insert(closings)
      .values({
        fromDate: p.from,
        toDate: to,
        givenKg: p.givenKg,
        peeledKg: p.peeledKg,
        soldKg: p.soldKg,
        labourPaid: p.labourPaid,
        closingRawKg,
        closingPeeledKg,
        rawUsedKg: r.rawUsedKg,
        lossKg: r.lossKg,
        lossPct: r.lossPct,
        ratioPct: r.ratioPct,
        garlicPerKg: r.garlicPerKg,
        labourPerKg: r.labourPerKg,
        spoiledKg: r.spoiledKg,
        spoilageCost: r.spoilageCost,
        closingRawValue: r.closingRawValue,
        rawLots: r.closingRawLots,
        peeledLots: r.closingPeeledLots,
        closingPeeledGarlic: r.closingPeeledGarlic,
        closingPeeledLabour: r.closingPeeledLabour,
      })
      .returning();
    // Bring the app's stock to what you weighed.
    for (const [kind, kg] of [["raw", closingRawKg - p.systemRawKg], ["peeled", closingPeeledKg - p.systemPeeledKg]] as const)
      if (Math.abs(kg) > 0.001) await tx.insert(stockAdjustments).values({ date: to, kind, kg, note: "Weighed at closing", closingId: c.id });
    // Orders with their own typed cost keep it.
    await tx
      .update(orders)
      .set({
        labourPerKg: sql`case when ${orders.labourFixed} then ${orders.labourPerKg} else ${r.labourPerKg}::double precision end`,
        costStatus: "final",
      })
      .where(and(gte(orders.date, p.from), lte(orders.date, to), ne(orders.costStatus, "old")));
    // Each order carries the cost of the stock it came from.
    for (const o of p.sales ?? [])
      await tx.update(orders).set({ garlicCostPerKg: r.orderGarlic[o.id] }).where(and(eq(orders.id, o.id), ne(orders.costStatus, "old")));
  });
  return { ok: true, message: `Closed. Real cost: ₹${(r.garlicPerKg + r.labourPerKg).toFixed(2)} per kg before packing.` };
}

/** Reopens the latest closed period (only the latest, so the chain stays correct). */
export async function undoLastClosing() {
  const last = await lastClosing();
  if (!last) return;
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.delete(stockAdjustments).where(eq(stockAdjustments.closingId, last.id));
    await tx
      .update(orders)
      .set({ costStatus: "estimate" })
      .where(and(gte(orders.date, last.fromDate), lte(orders.date, last.toDate), eq(orders.costStatus, "final")));
    await tx.delete(closings).where(eq(closings.id, last.id));
  });
}
