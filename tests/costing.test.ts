import test from "node:test";
import assert from "node:assert/strict";
import {
  closePeriod, peelStats, batchPay, lowestPrice, costFromLots, cashStatement, breakEven, allocateOverhead, cashForecast, ageBuckets, buyPlan,
} from "../src/lib/costing";
import { orderTotals } from "../src/lib/calc";

const near = (a: number, b: number, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} should be about ${b}`);

// The example agreed in chat: buy 500 kg at ₹112 all-in, give 540 kg, get 380 kg peeled, 60 kg unpeeled left.
const week = {
  openingRawKg: 0, openingRawValue: 0, boughtKg: 500, boughtValue: 56000, closingRawKg: 60,
  openingPeeledKg: 0, openingPeeledGarlic: 0, openingPeeledLabour: 0,
  givenKg: 540, peeledKg: 380, labourPaid: 2280, soldKg: 380, closingPeeledKg: 0,
};

test("unpeeled garlic that comes back is not counted as loss", () => {
  const r = closePeriod(week);
  assert.equal(r.error, null);
  near(r.rawUsedKg, 440); near(r.lossKg, 60); near(r.lossPct, 13.64); near(r.ratioPct, 70.37);
});
test("garlic and labour cost per peeled kg match the agreed example", () => {
  const r = closePeriod(week);
  near(r.garlicPerKg, 129.68); near(r.labourPerKg, 6); near(r.garlicPerKg + r.labourPerKg + 5.8, 141.48);
});
test("every rupee lands in sold, spoiled or closing stock", () => {
  const r = closePeriod({ ...week, openingRawKg: 40, openingRawValue: 4000, openingPeeledKg: 20, openingPeeledGarlic: 2600, openingPeeledLabour: 170, soldKg: 350, closingPeeledKg: 45 });
  near(r.spoiledKg, 5);
  near(r.soldGarlic + 350 * r.labourPerKg + r.spoilageCost + r.closingRawValue + r.closingPeeledGarlic + r.closingPeeledLabour, 4000 + 56000 + 2600 + 170 + 2280, 0.001);
});
test("impossible counts are refused", () => {
  assert.match(closePeriod({ ...week, closingRawKg: 600 }).error!, /unpeeled/i);
  assert.match(closePeriod({ ...week, closingRawKg: 200 }).error!, /peeled/i);
  assert.match(closePeriod({ ...week, closingPeeledKg: 10 }).error!, /peeled/i);
  assert.match(closePeriod({ ...week, closingRawKg: -1 }).error!, /minus/i);
});
test("a period with nothing peeled keeps the opening stock cost", () => {
  const r = closePeriod({ ...week, closingRawKg: 500, givenKg: 0, peeledKg: 0, labourPaid: 0, openingPeeledKg: 10, openingPeeledGarlic: 1300, openingPeeledLabour: 80, soldKg: 4, closingPeeledKg: 6 });
  assert.equal(r.error, null); near(r.garlicPerKg, 130); near(r.labourPerKg, 8); near(r.ratioPct, 0);
});
test("peeling stats separate the machine ratio from real loss", () => {
  const s = peelStats([{ rawKg: 100, peeledKg: 70, returnedKg: 20 }, { rawKg: 20, peeledKg: 14, returnedKg: 4 }]);
  near(s.ratioPct!, 70); near(s.lossPct!, 12.5);
  assert.equal(peelStats([]).ratioPct, null);
});
test("labour is paid on peeled kg only, and can be zero", () => {
  assert.equal(batchPay(70, 6), 420);
  assert.equal(batchPay(70, 0), 0);
});
test("orders with their own labour keep it, and the rest share what is left", () => {
  // Paid 2280. One 80 kg order cost no labour, one 50 kg order cost 10 per kg (500). 250 kg share 1780.
  const r = closePeriod({ ...week, fixedLabourKg: 130, fixedLabourValue: 500 });
  assert.equal(r.error, null);
  near(r.labourPerKg, 7.12); near(r.garlicPerKg, 129.68);
  near(250 * r.labourPerKg + 500, 2280, 0.001);
});
test("orders with their own garlic cost keep it too", () => {
  const r = closePeriod({ ...week, fixedGarlicKg: 80, fixedGarlicValue: 8000 });
  near(300 * r.garlicPerKg + 8000, 49280, 0.001);
});
test("fixed order costs that do not fit the money spent are refused", () => {
  assert.match(closePeriod({ ...week, fixedLabourKg: 100, fixedLabourValue: 3000 }).error!, /labour/i);
  assert.match(closePeriod({ ...week, fixedLabourKg: 380, fixedLabourValue: 0 }).error!, /labour/i);
  assert.match(closePeriod({ ...week, fixedGarlicKg: 100, fixedGarlicValue: 60000 }).error!, /garlic/i);
  assert.equal(closePeriod({ ...week, labourPaid: 0, fixedLabourKg: 380, fixedLabourValue: 0 }).error, null);
});
test("lowest price covers delivery and the margin", () => {
  near(lowestPrice({ costPerKg: 144.01, kg: 10, delivery: 40, charged: 0, marginPct: 0 }), 148.01);
  near(lowestPrice({ costPerKg: 144.01, kg: 2, delivery: 40, charged: 0, marginPct: 25 }), 218.68);
});
test("break-even kg, safety margin and what-ifs", () => {
  const b = breakEven({ fixed: 10000, price: 230, variable: 150, soldKg: 200 });
  near(b.kg!, 125); near(b.safetyPct!, 37.5);
  near(b.ifFixedUp10!, 137.5); near(b.ifCostUp5!, 10000 / 72.5);
  assert.equal(breakEven({ fixed: 1, price: 100, variable: 120, soldKg: 1 }).kg, null);
});
test("overhead is shared by kg and adds back up", () => {
  const r = allocateOverhead([{ kg: 30, profit: 1500 }, { kg: 10, profit: 300 }], 1000);
  near(r[0].overhead, 750); near(r[1].net, 50);
});
test("cash forecast rolls the balance and spreads dues", () => {
  const f = cashForecast({ opening: 10000, weeklyIn: 5000, weeklyOut: 6000, dues: 4000, bills: 2000, weeks: 4 });
  assert.equal(f.length, 4);
  near(f[0].close, 10000 + 5000 + 2000 - 6000 - 2000); near(f[3].close, 10000 + 20000 + 4000 - 24000 - 2000);
});
test("money due is grouped by age", () => {
  assert.deepEqual(ageBuckets([{ days: 3, amount: 100 }, { days: 7, amount: 50 }, { days: 12, amount: 20 }, { days: 25, amount: 5 }, { days: 40, amount: 1 }]), [150, 20, 5, 1]);
});
test("buying plan counts peeled and unpeeled stock", () => {
  const p = buyPlan({ peeledKg: 30, rawKg: 100, lossPct: 10, ratioPct: 70, dailyKg: 15, coverDays: 7 });
  near(p.daysLeft!, 8); near(p.rawToBuy, 0);
  const q = buyPlan({ peeledKg: 15, rawKg: 0, lossPct: 10, ratioPct: 70, dailyKg: 15, coverDays: 7 });
  near(q.rawToBuy, 100); near(q.giveForOneDay, 21.43);
});
test("order profit uses the closed cost and your delivery share", () => {
  const t = orderTotals({ kg: 10, rate: 230, deliveryCharge: 0, deliveryCost: 40, garlicCostPerKg: 129.684, packingPerKg: 5.8, labourPerKg: 8.526 });
  near(t.profit, 819.9, 0.05);
});

// Old stock: 100 kg at 100. New stock: 100 kg at 150. Peeled 80 kg from each 100 kg.
const twoLots = {
  ...week, boughtKg: 200, boughtValue: 25000, closingRawKg: 0, givenKg: 220, peeledKg: 160, labourPaid: 960, soldKg: 130, closingPeeledKg: 30,
  boughtLots: [{ label: "old", kg: 100, value: 10000 }, { label: "new", kg: 100, value: 15000 }],
  sales: [{ id: 1, kg: 50 }, { id: 2, kg: 50 }, { id: 3, kg: 30 }],
};
test("orders use the old stock first, then the new stock at its new rate", () => {
  const r = closePeriod(twoLots);
  assert.equal(r.error, null);
  near(r.orderGarlic[1], 125); // all old: 10000 / 80
  near(r.orderGarlic[2], (30 * 125 + 20 * 187.5) / 50); // half and half
  near(r.orderGarlic[3], 187.5); // all new: 15000 / 80
  near(r.closingPeeledGarlic, 30 * 187.5);
  near(50 * r.orderGarlic[1] + 50 * r.orderGarlic[2] + 30 * r.orderGarlic[3] + r.closingPeeledGarlic, 25000, 0.001);
});
test("buying new stock does not change what old-stock orders cost", () => {
  const before = closePeriod({ ...twoLots, boughtKg: 100, boughtValue: 10000, boughtLots: twoLots.boughtLots.slice(0, 1), givenKg: 110, peeledKg: 80, soldKg: 50, closingPeeledKg: 30, sales: [{ id: 1, kg: 50 }] });
  const after = closePeriod({ ...twoLots, closingRawKg: 100, givenKg: 110, peeledKg: 80, soldKg: 50, closingPeeledKg: 30, sales: [{ id: 1, kg: 50 }] });
  near(before.orderGarlic[1], 125); near(after.orderGarlic[1], 125);
  near(after.closingRawValue, 15000);
  assert.deepEqual(after.closingRawLots.map((l) => l.label), ["new"]);
});
test("a new order is costed from the stock it will come from", () => {
  const lots = [{ label: "old", kg: 10, value: 1250 }, { label: "new", kg: 80, value: 15000 }];
  near(costFromLots(lots, 10), 125);
  near(costFromLots(lots, 20), 156.25);
  near(costFromLots(lots, 200), (1250 + 190 * 187.5) / 200); // more than you have: priced at the newest rate
  assert.equal(costFromLots([], 5), 0);
});
test("cash is what you put in and collected, less what you paid", () => {
  const c = cashStatement({ opening: 500, putIn: 25000, collected: 40000, garlic: 34000, labour: 2000, packing: 900, delivery: 1200, expenses: 7000, takenOut: 3000 });
  assert.equal(c.closing, 17400); assert.equal(c.in, 65000); assert.equal(c.out, 48100);
});
