// Money followed purchase by purchase.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { splitSales } from "../src/lib/rounds";

delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "garlic-rounds-"));
process.env.GB_DATA_DIR = path.join(dir, "db");
after(async () => {
  const db = (await (await import("../src/db")).getDb()) as unknown as { $client: { close(): Promise<void> } };
  await db.$client.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const near = (a: number, b: number, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} should be about ${b}`);

const lots = [{ id: 1, date: "2026-01-01", rawKg: 100, keep: 0.8 }, { id: 2, date: "2026-01-10", rawKg: 50, keep: 0.8 }];
const base = { lots, closed: [], added: [], removed: [], peels: [] };

test("an order that finishes the old garlic is shared with the next purchase", () => {
  const r = splitSales({ ...base, sales: [{ id: 1, date: "2026-01-02", kg: 70 }, { id: 2, date: "2026-01-11", kg: 20 }] });
  assert.deepEqual(r.sales.get(1), [{ lot: 1, kg: 70 }]);
  assert.deepEqual(r.sales.get(2)!.map((x) => [x.lot, Math.round(x.kg)]), [[1, 10], [2, 10]]);
  near(r.left.get(1)!, 0); near(r.left.get(2)!, 30);
});
test("garlic can't be sold from a purchase that was not bought yet", () => {
  const r = splitSales({ ...base, sales: [{ id: 1, date: "2026-01-05", kg: 90 }] });
  assert.deepEqual(r.sales.get(1), [{ lot: 1, kg: 90 }]); // it simply gave more than expected
  near(r.left.get(2)!, 40);
});
test("a closed week uses the weights you took, not the guess", () => {
  const r = splitSales({ ...base, closed: [{ to: "2026-01-07", rawUsedKg: 60, peeledKg: 45, closingPeeledKg: 4 }], sales: [{ id: 1, date: "2026-01-03", kg: 40 }] });
  near(r.left.get(1)!, 4 + 40 * 0.8); // 45 − 40 sold − 1 spoiled, and 40 kg raw still to peel
});

test("every rupee lands in one purchase, and together they equal cash remaining", async () => {
  const s = await import("../src/db/schema");
  const db = await (await import("../src/db")).getDb();
  const { cashByPurchase, cashOutBetween, cashBetween, moneyNow } = await import("../src/lib/cash");
  const { getSettings } = await import("../src/lib/settings");
  const { currentCosts } = await import("../src/lib/queries");
  const [c] = await db.insert(s.customers).values({ name: "A", phone: "9000000001", type: "Hotel" }).returning();
  const buy = (date: string, rawKg: number, wastagePct: number, total: number, amountPaid = total) => ({ date, rawKg, rate: 100, taxPct: 0, transportPerKg: 0, wastagePct, rawCostPerKg: total / rawKg, peeledCostPerKg: total / rawKg / (1 - wastagePct / 100), total, amountPaid });
  await db.insert(s.purchases).values([buy("2026-01-01", 100, 30, 10000), buy("2026-01-10", 50, 20, 6000, 4000)]);
  await db.insert(s.cashEntries).values([{ date: "2026-01-01", kind: "in", amount: 12000 }, { date: "2026-01-12", kind: "out", amount: 500 }]);
  await db.insert(s.expenses).values([{ date: "2025-12-30", category: "Other", amount: 200 }, { date: "2026-01-05", category: "Rent", amount: 1000 }, { date: "2026-01-11", category: "Petrol", amount: 300 }]);
  const o = { customerId: c.id, garlicCostPerKg: 1, packingPerKg: 5, labourPerKg: 6, deliveryCost: 40, rate: 200 };
  await db.insert(s.orders).values([
    { ...o, billNo: 1, date: "2026-01-02", deliveryDate: "2026-01-02", kg: 60, amountPaid: 12000 },
    { ...o, billNo: 2, date: "2026-01-11", deliveryDate: "2026-01-11", kg: 20, amountPaid: 0, payStatus: "later" },
  ]);
  await db.insert(s.payments).values({ customerId: c.id, date: "2026-01-13", amount: 1000 });
  await db.insert(s.peelBatches).values([{ date: "2026-01-02", rawKg: 100, peeledKg: 70, labourRate: 6, pay: 420, paid: true }, { date: "2026-01-11", rawKg: 13, peeledKg: 10, labourRate: 6, pay: 60, paid: false }]);

  const set = await getSettings();
  const r = await cashByPurchase(set);
  const [a, b] = r.rounds;
  // First purchase gives 70 kg: 60 from order 1 and 10 from order 2.
  near(a.soldKg, 70); near(a.leftKg, 0); near(a.sales, 14000); near(a.collected, 12500); near(a.toCollect, 1500);
  near(a.packing, 350); near(a.delivery, 60); near(a.labour, 420);
  near(a.back, 12500 - 350 - 60 - 420); near(a.expenses, 1200); near(a.net, a.back - 10000 - 1200);
  near(b.soldKg, 10); near(b.leftKg, 30); near(b.paid, 4000); near(b.expenses, 300); near(b.takenOut, 500);
  const now = await moneyNow(set);
  near(now.putIn + r.rounds.reduce((x, y) => x + y.net, 0) + r.other, now.cash);

  // The dates view lists exactly what the statement counts.
  const out = await cashOutBetween("2026-01-05", "2026-01-11");
  const st = await cashBetween("2026-01-05", "2026-01-11");
  near(out.reduce((x, y) => x + y.amount, 0), st.out);
  assert.deepEqual([...new Set(out.map((x) => x.date))], ["2026-01-05", "2026-01-10", "2026-01-11"]);
  assert.equal(out[0].label, "Rent");

  // Stock uses the loss typed on each purchase until there is a real, weighed one.
  near((await currentCosts(set)).lots.reduce((x, l) => x + l.kg, 0), 30);
});
