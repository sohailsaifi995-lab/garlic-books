// Runs against a real (throwaway) Postgres in a temp folder.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { is } from "drizzle-orm";
import { PgTable, getTableConfig } from "drizzle-orm/pg-core";

delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "garlic-reset-"));
process.env.GB_DATA_DIR = path.join(dir, "db");

after(async () => {
  const db = (await (await import("../src/db")).getDb()) as unknown as { $client: { close(): Promise<void> } };
  await db.$client.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("deleting all entries empties every table except login and settings, and bills start at 1 again", async () => {
  const s = await import("../src/db/schema");
  const db = await (await import("../src/db")).getDb();
  const { saveSettings, getSettings } = await import("../src/lib/settings");
  const { nextBillNo } = await import("../src/lib/queries");
  const { deleteAllEntries } = await import("../src/lib/reset");

  await db.insert(s.users).values({ name: "Owner", login: "9000000001", passwordHash: "x", role: "owner" });
  await saveSettings({ businessName: "My Garlic", deliveryCostPerOrder: 55, sessionSecret: "keep" });
  const [c] = await db.insert(s.customers).values({ name: "A", phone: "9000000002", type: "Hotel" }).returning();
  const [w] = await db.insert(s.workers).values({ name: "W" }).returning();
  await db.insert(s.orders).values({ billNo: 7, customerId: c.id, date: "2026-01-02", kg: 5, rate: 230, garlicCostPerKg: 1, packingPerKg: 1, labourPerKg: 1, deliveryDate: "2026-01-03" });
  await db.insert(s.payments).values({ customerId: c.id, date: "2026-01-02", amount: 10 });
  await db.insert(s.purchases).values({ date: "2026-01-01", rawKg: 50, rate: 100, taxPct: 8, transportPerKg: 4, wastagePct: 15, rawCostPerKg: 112, peeledCostPerKg: 131, total: 5600, amountPaid: 5600 });
  await db.insert(s.peelBatches).values({ workerId: w.id, date: "2026-01-01", rawKg: 10, peeledKg: 7, labourRate: 6, pay: 42 });
  await db.insert(s.stockAdjustments).values({ date: "2026-01-01", kind: "raw", kg: 1 });
  await db.insert(s.cashEntries).values({ date: "2026-01-01", kind: "in", amount: 1000 });
  await db.insert(s.expenses).values({ date: "2026-01-01", category: "Rent", amount: 100, recurring: true });
  await db.insert(s.mandiRates).values({ date: "2026-01-01", mandi: "M", rate: 100 });
  const n = { fromDate: "2026-01-01", toDate: "2026-01-07", givenKg: 1, peeledKg: 1, rawUsedKg: 1, lossKg: 0, lossPct: 0, ratioPct: 1, garlicPerKg: 1, labourPerKg: 1, soldKg: 1, spoiledKg: 0, spoilageCost: 0, closingRawKg: 0, closingRawValue: 0, closingPeeledKg: 0, closingPeeledGarlic: 0, closingPeeledLabour: 0 };
  await db.insert(s.closings).values(n);

  // Every table in the schema, so a table added later can't be forgotten.
  const tables = Object.values(s).filter((t) => is(t, PgTable)) as PgTable[];
  assert.equal(tables.length, 13);
  for (const t of tables) assert.equal((await db.select().from(t)).length, 1, `${getTableConfig(t).name} has a row to begin with`);

  await deleteAllEntries();

  for (const t of tables) {
    const name = getTableConfig(t).name;
    assert.equal((await db.select().from(t)).length, name === "users" || name === "settings" ? 1 : 0, name);
  }
  const after = await getSettings();
  assert.deepEqual([after.businessName, after.deliveryCostPerOrder, after.sessionSecret], ["My Garlic", 55, "keep"]);
  assert.equal(await nextBillNo(), 1);
});
