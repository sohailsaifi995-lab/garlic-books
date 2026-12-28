// Runs against a real (throwaway) Postgres in a temp folder.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";

delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "garlic-test-"));
process.env.GB_DATA_DIR = path.join(dir, "db");

const near = (a: number, b: number, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} should be about ${b}`);
type M = { db: typeof import("../src/db"); s: typeof import("../src/db/schema"); c: typeof import("../src/lib/closing"); q: typeof import("../src/lib/queries") };
let m: M;

before(async () => {
  m = { db: await import("../src/db"), s: await import("../src/db/schema"), c: await import("../src/lib/closing"), q: await import("../src/lib/queries") };
  const db = await m.db.getDb();
  const [cust] = await db.insert(m.s.customers).values({ name: "Test Hotel", phone: "9000000001", type: "Hotel" }).returning();
  await db.insert(m.s.purchases).values({ date: "2026-01-05", rawKg: 500, rate: 100, taxPct: 8, transportPerKg: 4, wastagePct: 15, rawCostPerKg: 112, peeledCostPerKg: 131.76, total: 56000, amountPaid: 56000 });
  await db.insert(m.s.peelBatches).values([
    { date: "2026-01-06", rawKg: 500, peeledKg: 352, returnedKg: 93, labourRate: 6, pay: 2112 },
    { date: "2026-01-08", rawKg: 40, peeledKg: 28, returnedKg: 7, repeat: true, labourRate: 6, pay: 168 },
  ]);
  const order = { customerId: cust.id, kg: 190, rate: 230, garlicCostPerKg: 1, packingPerKg: 5.8, labourPerKg: 1, deliveryDate: "2026-01-09", costStatus: "estimate" };
  await db.insert(m.s.orders).values([{ ...order, billNo: 1, date: "2026-01-07" }, { ...order, billNo: 2, date: "2026-01-09" }, { ...order, billNo: 3, date: "2026-01-09", kg: 0.0001, costStatus: "old" }]);
});
after(async () => {
  const db = (await m.db.getDb()) as unknown as { $client: { close(): Promise<void> } };
  await db.$client.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("returned garlic goes back into raw stock", async () => {
  near((await m.q.stockLevels()).raw, 60);
});
test("closing writes the real cost to that week's orders, locks it, and undo reopens it", async () => {
  const db = await m.db.getDb();
  assert.equal((await m.c.closeBooks("2026-01-11", 600, 0)).ok, false);
  const r = await m.c.closeBooks("2026-01-11", 60, 0);
  assert.equal(r.ok, true, r.message);
  const rows = await db.select().from(m.s.orders).orderBy(m.s.orders.billNo);
  near(rows[0].garlicCostPerKg, 129.68); near(rows[0].labourPerKg, 6);
  assert.equal(rows[0].costStatus, "final");
  assert.equal(rows[2].garlicCostPerKg, 1, "orders from the old version keep their cost");
  assert.match((await m.c.lockedMessage("2026-01-11"))!, /closed/);
  assert.equal(await m.c.lockedMessage("2026-01-12"), null);
  near((await m.q.currentCosts((await import("../src/lib/settings")).DEFAULT_SETTINGS)).garlic, 129.68);
  await m.c.undoLastClosing();
  assert.equal(await m.c.lockedMessage("2026-01-11"), null);
  assert.equal((await db.select().from(m.s.orders).where(eq(m.s.orders.billNo, 1)))[0].costStatus, "estimate");
});
test("labour really paid can be typed at closing, and an order's own costs are kept", async () => {
  const db = await m.db.getDb();
  await db.update(m.s.orders).set({ labourPerKg: 0, labourFixed: true }).where(eq(m.s.orders.billNo, 2));
  const r = await m.c.closeBooks("2026-01-11", 60, 0, 1900);
  assert.equal(r.ok, true, r.message);
  const rows = await db.select().from(m.s.orders).orderBy(m.s.orders.billNo);
  near(rows[0].labourPerKg, 10); assert.equal(rows[1].labourPerKg, 0);
  near(rows[1].garlicCostPerKg, 129.68); assert.equal(rows[1].costStatus, "final");
  await m.c.undoLastClosing();
  assert.equal((await db.select().from(m.s.orders).where(eq(m.s.orders.billNo, 2)))[0].labourFixed, true);
});
test("the next week starts from the weighed stock", async () => {
  await m.c.closeBooks("2026-01-11", 58, 0);
  const s = await m.q.stockLevels();
  near(s.raw, 58); near(s.peeled, 0);
  const p = await m.c.openPeriod("2026-01-18");
  assert.equal(p!.from, "2026-01-12");
  near(p!.openingRawKg, 58); near(p!.openingRawValue, 58 * 112);
});
test("cash adds up from investment, sales, purchases and wages", async () => {
  const db = await m.db.getDb();
  const cash = await import("../src/lib/cash");
  await db.insert(m.s.cashEntries).values([{ date: "2026-01-04", kind: "in", amount: 60000 }, { date: "2026-01-10", kind: "out", amount: 1000 }]);
  await db.update(m.s.orders).set({ amountPaid: 10000, deliveryCost: 40 }).where(eq(m.s.orders.billNo, 1));
  const c = await cash.cashBetween("2026-01-01", "2026-01-31");
  near(c.closing, 60000 + 10000 - 1000 - 56000 - 40 - 380.0001 * 5.8, 0.1); // wages are not paid yet
  near((await cash.cashBetween("2026-02-01", "2026-02-28")).opening, c.closing);
});
test("new stock gets its own rate only after the old stock is used", async () => {
  const db = await m.db.getDb();
  await db.insert(m.s.purchases).values({ date: "2026-01-13", mandi: "New", rawKg: 100, rate: 140, taxPct: 0, transportPerKg: 0, wastagePct: 15, rawCostPerKg: 140, peeledCostPerKg: 0, total: 14000, amountPaid: 14000 });
  const { DEFAULT_SETTINGS } = await import("../src/lib/settings");
  const c = await m.q.currentCosts(DEFAULT_SETTINGS);
  assert.equal(c.lots.length, 2);
  near(c.lots[0].value / c.lots[0].kg, 112 / (1 - c.lossPct / 100)); near(c.lots[1].value / c.lots[1].kg, 140 / (1 - c.lossPct / 100));
  near(c.garlic, 112 / (1 - c.lossPct / 100));
});
test("updating an old database keeps old wages and delivery costs", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite();
  const files = fs.readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort();
  const run = async (f: string) => { for (const q of fs.readFileSync(path.join("drizzle", f), "utf8").split("--> statement-breakpoint")) if (q.trim()) await pg.exec(q); };
  await pg.exec('CREATE SCHEMA IF NOT EXISTS "garlic_books_probe"');
  await run(files[0]);
  await pg.exec(`INSERT INTO garlic_books.customers (name, phone, type) VALUES ('A','1','Hotel'),('B','2','Home');
    INSERT INTO garlic_books.peel_batches (date, raw_kg, peeled_kg, labour_rate) VALUES ('2026-01-01', 100, 70, 6);
    INSERT INTO garlic_books.orders (bill_no, customer_id, date, kg, rate, delivery_cost, garlic_cost_per_kg, packing_per_kg, labour_per_kg, delivery_date)
    VALUES (1,1,'2026-01-01',5,230,60,150,5.8,6,'2026-01-02'),(2,2,'2026-01-01',5,230,60,150,5.8,6,'2026-01-02');`);
  await run(files[1]);
  const b = (await pg.query<{ pay: number }>("select pay from garlic_books.peel_batches")).rows[0];
  const o = (await pg.query<{ b2b: boolean; delivery_cost: number; cost_status: string }>("select b2b, delivery_cost, cost_status from garlic_books.orders order by bill_no")).rows;
  assert.equal(b.pay, 420);
  assert.deepEqual(o, [{ b2b: true, delivery_cost: 60, cost_status: "old" }, { b2b: false, delivery_cost: 60, cost_status: "old" }]);
  await pg.close();
});
