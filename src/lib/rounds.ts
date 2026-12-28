// Follows each purchase from the mandi to the customer: which orders were sold from which garlic.
// The oldest garlic always goes first. Pure functions: no database.
import { takeLots, type Lot } from "./costing";

export type RoundInput = {
  lots: { id: number; date: string; rawKg: number; keep: number }[]; // keep = peeled kg from 1 kg raw
  closed: { to: string; rawUsedKg: number; peeledKg: number; closingPeeledKg: number }[]; // weighed weeks, oldest first
  sales: { id: number; date: string; kg: number }[]; // oldest first
  peels: { id: number; date: string; kg: number }[]; // peeled kg, oldest first
  added: { date: string; kg: number }[]; // stock found by a correction, as peeled kg
  removed: { date: string; kg: number }[]; // stock taken away by a correction, as peeled kg
};
export type Share = { lot: number; kg: number };

/** Garlic that was there before the first purchase. */
export const EARLIER = 0;

type Item = Lot & { id: number; date: string };
const total = (l: Lot[]) => l.reduce((a, x) => a + x.kg, 0);

export function splitSales(p: RoundInput) {
  const item = (l: { id: number; date: string }, kg: number): Item => ({ id: l.id, date: l.date, label: String(l.id), kg, value: 0 });
  const take = (q: Item[], kg: number) => takeLots(q, kg) as [Item[], Item[]];
  const share = (into: Map<number, Share[]>, id: number, date: string, kg: number, queue: Item[]): Item[] => {
    // Only garlic already bought on that day can be used.
    const [taken, rest] = take(queue.filter((l) => l.date <= date), kg);
    const parts = taken.map((l) => ({ lot: l.id, kg: l.kg }));
    const short = kg - total(taken);
    if (short > 1e-6) {
      // Sold more than expected: the newest garlic of that day gave more than the guess.
      const newest = p.lots.filter((l) => l.date <= date).at(-1)?.id ?? p.lots[0]?.id ?? EARLIER;
      const same = parts.find((x) => x.lot === newest);
      if (same) same.kg += short;
      else parts.push({ lot: newest, kg: short });
    }
    into.set(id, parts);
    return [...rest, ...queue.filter((l) => l.date > date)];
  };

  const sales = new Map<number, Share[]>();
  const labour = new Map<number, Share[]>();
  const spans = [...p.closed.map((c, i) => ({ ...c, from: i ? p.closed[i - 1].to : "" })), null];
  let raw: (Item & { keep: number })[] = [];
  let peeled: Item[] = [];
  for (const w of spans) {
    const from = w ? w.from : (p.closed.at(-1)?.to ?? "");
    const inside = (d: string) => d > from && (!w || d <= w.to);
    raw.push(...p.lots.filter((l) => inside(l.date)).map((l) => ({ ...item(l, l.rawKg), keep: l.keep })));
    const extra = p.added.filter((x) => inside(x.date)).reduce((a, x) => a + x.kg, 0);
    let queue: Item[] = [...(extra > 0 ? [item({ id: EARLIER, date: "" }, extra)] : []), ...peeled];
    if (w) {
      const [used, rest] = takeLots(raw, w.rawUsedKg) as [typeof raw, typeof raw];
      const keep = total(used) > 0 ? w.peeledKg / total(used) : 0;
      queue.push(...used.map((l) => ({ ...item(l, l.kg * keep) })).filter((l) => l.kg > 0));
      raw = rest;
    } else {
      queue.push(...raw.map((l) => item(l, l.kg * l.keep)).filter((l) => l.kg > 0));
    }
    // Labour follows the same garlic, in the order it was peeled.
    let toPeel = queue;
    for (const b of p.peels) if (inside(b.date)) toPeel = share(labour, b.id, b.date, b.kg, toPeel);
    for (const o of p.sales) if (inside(o.date)) queue = share(sales, o.id, o.date, o.kg, queue);
    if (w) queue = take(queue, total(queue) - w.closingPeeledKg)[1]; // the rest dried out or spoiled
    else queue = take(queue, p.removed.filter((x) => inside(x.date)).reduce((a, x) => a + x.kg, 0))[1];
    peeled = queue;
  }
  const left = new Map(p.lots.map((l) => [l.id, 0]));
  for (const l of peeled) left.set(l.id, (left.get(l.id) ?? 0) + l.kg);
  return { sales, labour, left };
}
