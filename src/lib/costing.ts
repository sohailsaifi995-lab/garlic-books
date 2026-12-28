// How a peeling business really works out its cost.
// Garlic that comes back unpeeled is NOT lost: it goes back to raw stock and is peeled again.
// Only skin and bad cloves are lost, and that is only known when you weigh what is left.
// Pure functions: no database, so the screens, the server and the tests all share them.

/** One purchase (or what is left of it). The oldest lot is always used first. */
export type Lot = { label: string; kg: number; value: number };

/** Takes kg from the front of the queue. */
export function takeLots(lots: Lot[], kg: number): [taken: Lot[], rest: Lot[]] {
  const taken: Lot[] = [];
  const rest: Lot[] = [];
  let need = kg;
  for (const l of lots) {
    const use = Math.min(l.kg, Math.max(0, need));
    need -= use;
    if (use > 1e-9) taken.push({ ...l, kg: use, value: (l.value * use) / l.kg });
    if (l.kg - use > 1e-9) rest.push({ ...l, kg: l.kg - use, value: (l.value * (l.kg - use)) / l.kg });
  }
  return [taken, rest];
}

const lotValue = (lots: Lot[]) => lots.reduce((a, l) => a + l.value, 0);
const lotKg = (lots: Lot[]) => lots.reduce((a, l) => a + l.kg, 0);

/** Garlic cost per kg for an order taken from these lots. Past the end, the newest rate is used. */
export function costFromLots(lots: Lot[], kg: number): number {
  const last = lots[lots.length - 1];
  if (!last || last.kg <= 0) return 0;
  const want = Math.max(kg, 0.001);
  const [taken] = takeLots(lots, want);
  const short = Math.max(0, want - lotKg(taken));
  return (lotValue(taken) + (short * last.value) / last.kg) / want;
}

export type PeriodInput = {
  openingRawKg: number;
  openingRawValue: number;
  boughtKg: number;
  boughtValue: number; // with mandi tax and transport
  closingRawKg: number; // weighed: unpeeled garlic left
  openingPeeledKg: number;
  openingPeeledGarlic: number; // ₹ of garlic inside the opening peeled stock
  openingPeeledLabour: number; // ₹ of labour inside the opening peeled stock
  givenKg: number; // everything given for peeling, repeats included
  peeledKg: number;
  labourPaid: number;
  // Orders where you typed the cost yourself: they keep it, the rest share what is left.
  fixedGarlicKg?: number;
  fixedGarlicValue?: number;
  fixedLabourKg?: number;
  fixedLabourValue?: number;
  // The same stock, split by purchase. Without these the opening stock and the bought stock are one lot each.
  openingRawLots?: Lot[];
  boughtLots?: Lot[];
  openingPeeledLots?: Lot[];
  sales?: { id: number; kg: number }[]; // orders without a typed garlic cost, oldest first
  soldKg: number;
  closingPeeledKg: number; // weighed: peeled garlic left
};

export type PeriodResult = {
  error: string | null;
  rawUsedKg: number;
  lossKg: number;
  lossPct: number;
  ratioPct: number;
  garlicPerKg: number;
  labourPerKg: number;
  spoiledKg: number;
  spoilageCost: number;
  closingRawValue: number;
  closingPeeledGarlic: number;
  closingPeeledLabour: number;
  orderGarlic: Record<number, number>; // garlic cost per kg of each order
  soldGarlic: number;
  closingRawLots: Lot[];
  closingPeeledLots: Lot[];
};

const TOLERANCE_KG = 0.05;
const TOLERANCE_RS = 1;
const div = (a: number, b: number) => (b > 0 ? a / b : 0);

export function closePeriod(p: PeriodInput): PeriodResult {
  const rawIn = p.openingRawKg + p.boughtKg;
  const one = (label: string, kg: number, value: number): Lot[] => (kg > 0 ? [{ label, kg, value }] : []);
  const rawLots = [
    ...(p.openingRawLots ?? one("Earlier stock", p.openingRawKg, p.openingRawValue)),
    ...(p.boughtLots ?? one("Bought", p.boughtKg, p.boughtValue)),
  ];
  const rawUsedKg = rawIn - p.closingRawKg;
  const lossKg = rawUsedKg - p.peeledKg;
  const poolKg = p.openingPeeledKg + p.peeledKg;
  const share = (total: number, fixedKg = 0, fixedValue = 0) => {
    const kg = poolKg - fixedKg;
    const value = total - fixedValue;
    // Too much fixed, or money left with no garlic to put it on.
    const bad = value < -TOLERANCE_RS || (fixedKg > 0 && kg < TOLERANCE_KG && Math.abs(value) > TOLERANCE_RS);
    return { perKg: kg < TOLERANCE_KG ? 0 : Math.max(0, div(value, kg)), bad };
  };
  const [usedLots, closingRawLots] = takeLots(rawLots, rawUsedKg);
  const keep = div(p.peeledKg, lotKg(usedLots));
  const poolLots = [
    ...(p.openingPeeledLots ?? one("Earlier stock", p.openingPeeledKg, p.openingPeeledGarlic)),
    ...usedLots.map((l) => ({ ...l, kg: l.kg * keep })),
  ].filter((l) => l.kg > 0);
  const garlicTotal = p.openingPeeledGarlic + lotValue(usedLots);
  const garlic = share(garlicTotal, p.fixedGarlicKg, p.fixedGarlicValue);
  const labour = share(p.openingPeeledLabour + p.labourPaid, p.fixedLabourKg, p.fixedLabourValue);
  const garlicPerKg = garlic.perKg;
  const labourPerKg = labour.perKg;
  const spoiled = poolKg - p.soldKg - p.closingPeeledKg;

  let error: string | null = null;
  if (p.closingRawKg < 0 || p.closingPeeledKg < 0) error = "Weight can't be minus.";
  else if (rawUsedKg < -TOLERANCE_KG)
    error = `Unpeeled garlic left can't be more than the ${rawIn.toFixed(1)} kg you had. Check the weight or a missing purchase.`;
  else if (lossKg < -TOLERANCE_KG)
    error = `You got ${p.peeledKg.toFixed(1)} kg peeled but only ${rawUsedKg.toFixed(1)} kg garlic was used. Check the weights.`;
  else if (spoiled < -TOLERANCE_KG)
    error = `Peeled garlic left can't be more than ${Math.max(0, poolKg - p.soldKg).toFixed(1)} kg. Check the weight or a missing peeling entry.`;
  else if (poolKg <= 0 && rawUsedKg > TOLERANCE_KG)
    error = "Garlic was used but no peeled garlic was entered. Add the peeling work first.";
  else if (p.labourPaid < 0) error = "Labour can't be minus.";
  else if (labour.bad) error = "The labour you typed on single orders does not match the labour paid. Change the labour paid here, or the cost on those orders.";
  else if (garlic.bad) error = "The garlic cost you typed on single orders does not match what the garlic cost you. Check those orders.";

  const spoiledKg = Math.max(0, spoiled);
  // Orders with a typed cost keep it, so every lot shrinks a little for the others.
  const freeKg = div(poolKg - (p.fixedGarlicKg ?? 0), poolKg);
  const freeValue = Math.max(0, div(garlicTotal - (p.fixedGarlicValue ?? 0), garlicTotal));
  let queue = poolLots.map((l) => ({ ...l, kg: l.kg * freeKg, value: l.value * freeValue })).filter((l) => l.kg > 1e-9);
  const sales = p.sales ?? [{ id: 0, kg: p.soldKg - (p.fixedGarlicKg ?? 0) }];
  const orderGarlic: Record<number, number> = {};
  let soldGarlic = p.fixedGarlicValue ?? 0;
  for (const o of sales) {
    orderGarlic[o.id] = costFromLots(queue.length ? queue : poolLots.slice(-1), o.kg);
    const [taken, rest] = takeLots(queue, o.kg);
    soldGarlic += lotValue(taken);
    queue = rest;
  }
  const [spoiledLots, closingPeeledLots] = takeLots(queue, spoiledKg);
  return {
    error,
    rawUsedKg,
    lossKg,
    lossPct: div(lossKg, rawUsedKg) * 100,
    ratioPct: div(p.peeledKg, p.givenKg) * 100,
    garlicPerKg,
    labourPerKg,
    spoiledKg,
    spoilageCost: lotValue(spoiledLots) + spoiledKg * labourPerKg,
    closingRawValue: lotValue(closingRawLots),
    closingPeeledGarlic: lotValue(closingPeeledLots),
    closingPeeledLabour: p.closingPeeledKg * labourPerKg,
    orderGarlic,
    soldGarlic,
    closingRawLots,
    closingPeeledLots,
  };
}

/** Machine ratio (peeled ÷ given) and real loss (skin, bad cloves) from peeling entries. */
export function peelStats(rows: { rawKg: number; peeledKg: number; returnedKg: number }[]) {
  const given = rows.reduce((a, r) => a + r.rawKg, 0);
  const peeled = rows.reduce((a, r) => a + r.peeledKg, 0);
  const returned = rows.reduce((a, r) => a + r.returnedKg, 0);
  const used = given - returned;
  return {
    given,
    peeled,
    returned,
    ratioPct: given > 0 ? (peeled / given) * 100 : null,
    lossPct: used > 0 ? (1 - peeled / used) * 100 : null,
  };
}

/** Labour is paid on peeled kg only. Garlic that came back is paid when it finally gets peeled. */
export function batchPay(peeledKg: number, rate: number): number {
  return peeledKg * rate;
}

export type CashParts = { opening: number; putIn: number; collected: number; garlic: number; labour: number; packing: number; delivery: number; expenses: number; takenOut: number };

export function cashStatement(c: CashParts) {
  const cashIn = c.putIn + c.collected;
  const cashOut = c.garlic + c.labour + c.packing + c.delivery + c.expenses + c.takenOut;
  return { ...c, in: cashIn, out: cashOut, closing: c.opening + cashIn - cashOut };
}

export function lowestPrice(o: { costPerKg: number; kg: number; delivery: number; charged: number; marginPct: number }): number {
  const cost = o.costPerKg + div(o.delivery - o.charged, o.kg);
  return o.marginPct < 100 ? cost / (1 - o.marginPct / 100) : NaN;
}

export function breakEven(o: { fixed: number; price: number; variable: number; soldKg: number }) {
  const at = (fixed: number, variable: number) => (o.price > variable ? fixed / (o.price - variable) : null);
  const kg = at(o.fixed, o.variable);
  return {
    kg,
    safetyPct: kg !== null && o.soldKg > 0 ? ((o.soldKg - kg) / o.soldKg) * 100 : null,
    ifFixedUp10: at(o.fixed * 1.1, o.variable),
    ifCostUp5: at(o.fixed, o.variable * 1.05),
  };
}

/** Rent and bills shared by kg, so every customer carries a fair part. */
export function allocateOverhead<T extends { kg: number; profit: number }>(rows: T[], overhead: number) {
  const total = rows.reduce((a, r) => a + r.kg, 0);
  return rows.map((r) => {
    const share = div(r.kg, total) * overhead;
    return { ...r, overhead: share, net: r.profit - share };
  });
}

/** Dues usually arrive over three weeks: half, then 30%, then 20%. Bills are paid in week 1. */
const DUES_SPREAD = [0.5, 0.3, 0.2];

export function cashForecast(o: { opening: number; weeklyIn: number; weeklyOut: number; dues: number; bills: number; weeks: number }) {
  let open = o.opening;
  return Array.from({ length: o.weeks }, (_, i) => {
    const dues = o.dues * (DUES_SPREAD[i] ?? 0);
    const bills = i === 0 ? o.bills : 0;
    const close = open + o.weeklyIn + dues - o.weeklyOut - bills;
    const row = { week: i + 1, open, sales: o.weeklyIn, dues, costs: o.weeklyOut, bills, close };
    open = close;
    return row;
  });
}

/** [0–7, 8–15, 16–30, 30+ days] */
export function ageBuckets(rows: { days: number; amount: number }[]): [number, number, number, number] {
  const b: [number, number, number, number] = [0, 0, 0, 0];
  for (const r of rows) b[r.days <= 7 ? 0 : r.days <= 15 ? 1 : r.days <= 30 ? 2 : 3] += r.amount;
  return b;
}

export function buyPlan(o: { peeledKg: number; rawKg: number; lossPct: number; ratioPct: number; dailyKg: number; coverDays: number }) {
  const keep = 1 - o.lossPct / 100;
  const ready = Math.max(0, o.peeledKg) + Math.max(0, o.rawKg) * keep;
  return {
    daysLeft: o.dailyKg > 0 ? ready / o.dailyKg : null,
    rawToBuy: keep > 0 ? Math.max(0, o.dailyKg * o.coverDays - ready) / keep : 0,
    giveForOneDay: o.ratioPct > 0 ? (o.dailyKg / o.ratioPct) * 100 : 0,
  };
}
