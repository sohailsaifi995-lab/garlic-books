// The garlic cost formulas from your spreadsheet, in one place.

export function rawCostPerKg(rate: number, taxPct: number, transportPerKg: number): number {
  return rate * (1 + taxPct / 100) + transportPerKg;
}

export function peeledCostPerKg(raw: number, wastagePct: number): number {
  const keep = 1 - wastagePct / 100;
  return keep > 0 ? raw / keep : 0;
}

export function packingPerKg(packetSizeKg: number, pouchCost: number, stickerCost: number): number {
  return packetSizeKg > 0 ? (pouchCost + stickerCost) / packetSizeKg : 0;
}

/** Highest mandi rate that still keeps the margin you want (before rent and bills). */
export function maxMandiRate(opts: {
  sellPrice: number;
  marginPct: number;
  extraPerKg: number; // packing + labour + delivery per kg
  wastagePct: number;
  transportPerKg: number;
  taxPct: number;
}): number {
  const allowedPeeled = opts.sellPrice * (1 - opts.marginPct / 100) - opts.extraPerKg;
  const allowedRaw = allowedPeeled * (1 - opts.wastagePct / 100);
  return (allowedRaw - opts.transportPerKg) / (1 + opts.taxPct / 100);
}

export function orderTotals(o: {
  kg: number;
  rate: number;
  deliveryCharge: number;
  deliveryCost: number;
  garlicCostPerKg: number;
  packingPerKg: number;
  labourPerKg: number;
}) {
  const sale = o.kg * o.rate + o.deliveryCharge;
  const garlic = o.kg * o.garlicCostPerKg;
  const packing = o.kg * o.packingPerKg;
  const labour = o.kg * o.labourPerKg;
  const cost = garlic + packing + labour + o.deliveryCost;
  const profit = sale - cost;
  return { sale, garlic, packing, labour, cost, profit, perKg: o.kg > 0 ? profit / o.kg : 0 };
}
