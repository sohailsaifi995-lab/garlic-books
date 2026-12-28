// Fills an EMPTY local database with made-up data so you can try the app.
// Run: npm run demo:seed     Every name, phone number and amount here is invented.
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";

// Demo login. Works only in the local demo database.
export const DEMO_LOGIN = "9000000000";
export const DEMO_PASSWORD = "garlic-demo";

async function main() {
  if (process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.VERCEL) throw new Error("Stopped: this script only fills a local demo database, never an online one.");
  const { getDb } = await import("../src/db");
  const t = await import("../src/db/schema");
  const { closeBooks, openPeriod } = await import("../src/lib/closing");
  const { currentCosts, syncPacking } = await import("../src/lib/queries");
  const { getSettings, saveSettings } = await import("../src/lib/settings");
  const { rawCostPerKg, peeledCostPerKg } = await import("../src/lib/calc");
  const { batchPay, costFromLots } = await import("../src/lib/costing");
  const { addDays, startOfWeek, startOfMonth, todayIST } = await import("../src/lib/dates");
  const r2 = (n: number) => Math.round(n * 100) / 100;

  const db = await getDb();
  for (const table of [t.users, t.customers, t.purchases]) {
    const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(table);
    if (Number(n) > 0) throw new Error("Stopped: this database already has data. Nothing was changed.");
  }

  await db.insert(t.users).values({ name: "Demo Owner", login: DEMO_LOGIN, passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10), role: "owner" });
  await saveSettings({ businessName: "Demo Garlic Business" });
  const s = await getSettings();
  const today = todayIST();
  const start = addDays(startOfWeek(today), -28);

  const people: [string, string, number, number, number][] = [
    // name, type, kg, price, order every n days
    ["Sample Hotel One", "Hotel", 10, 215, 2],
    ["Sample Hotel Two", "Hotel", 8, 220, 3],
    ["Sample Restaurant", "Hotel", 6, 225, 3],
    ["Sample Wholesaler", "Distributor", 15, 185, 5],
    ["Sample Home A", "Home", 1, 260, 7],
    ["Sample Home B", "Home", 2, 250, 9],
    ["Sample Home C", "Home", 1, 260, 10],
    ["Sample Home D", "Home", 2, 250, 6],
  ];
  const custs = await db.insert(t.customers).values(people.map(([name, type], i) => ({ name, type, phone: `90000001${String(i).padStart(2, "0")}`, address: "Sample address" }))).returning();
  const [w1, w2] = await db.insert(t.workers).values([{ name: "Worker 1" }, { name: "Worker 2" }]).returning();

  // Each week: kg bought, mandi, rate, and how well the machine peeled (peeled share, returned share).
  const weeks = [
    { kg: 150, mandi: "Mandi 1", rate: 98, peel: 0.7, back: 0.19 },
    { kg: 122, mandi: "Mandi 2", rate: 104, peel: 0.66, back: 0.24 },
    { kg: 118, mandi: "Mandi 1", rate: 96, peel: 0.73, back: 0.17 },
    { kg: 124, mandi: "Mandi 2", rate: 101, peel: 0.69, back: 0.21 },
  ];
  let bill = 1;
  for (const [i, w] of weeks.entries()) {
    const mon = addDays(start, i * 7);
    const raw = rawCostPerKg(w.rate, s.mandiTaxPct, s.transportPerKg);
    await db.insert(t.mandiRates).values([
      { date: mon, mandi: w.mandi, rate: w.rate, transportPerKg: s.transportPerKg },
      { date: mon, mandi: w.mandi === "Mandi 1" ? "Mandi 2" : "Mandi 1", rate: w.rate + (i % 2 ? -3 : 4), transportPerKg: s.transportPerKg },
    ]);
    await db.insert(t.purchases).values({
      date: mon, mandi: w.mandi, rawKg: w.kg, rate: w.rate, taxPct: s.mandiTaxPct, transportPerKg: s.transportPerKg, wastagePct: s.lossPct,
      rawCostPerKg: r2(raw), peeledCostPerKg: r2(peeledCostPerKg(raw, s.lossPct)), total: r2(w.kg * raw), amountPaid: i === 3 ? 8000 : r2(w.kg * raw),
    });
    // New garlic twice, then the returned garlic is peeled again.
    let back = 0;
    for (const [day, workerId, share] of [[0, w1.id, 0.5], [2, w2.id, 0.45], [4, w1.id, 0]] as const) {
      const repeat = share === 0;
      const given = r2(repeat ? back : w.kg * share);
      const returned = r2(given * w.back);
      back = repeat ? returned : back + returned;
      await db.insert(t.peelBatches).values({ date: addDays(mon, day), workerId, rawKg: given, peeledKg: r2(given * w.peel), returnedKg: returned, repeat, labourRate: s.labourPerKg, pay: r2(batchPay(r2(given * w.peel), s.labourPerKg)), paid: i < 3 });
    }
    for (let d = 0; d < 7; d++) {
      const date = addDays(mon, d);
      for (const [c, [, type, kg, rate, every]] of people.entries()) {
        if ((i * 7 + d + c * 2) % every !== 0) continue;
        const b2b = s.b2bTypes.includes(type);
        const deliveryCost = 30 + ((d + c) % 3) * 10;
        const now = await currentCosts(s);
        const paid = !b2b || (i < 2 && c !== 3) || (i === 2 && c === 0);
        await db.insert(t.orders).values({
          billNo: bill++, customerId: custs[c].id, date, deliveryDate: date, kg, rate, b2b, deliveryCost,
          garlicCostPerKg: r2(costFromLots(now.lots, kg)), packingPerKg: r2(now.packing), labourPerKg: r2(now.labour), costStatus: "estimate",
          payStatus: paid ? "paid" : "later", amountPaid: paid ? kg * rate : 0, deliveryStatus: "delivered",
        });
      }
    }
    if (i < 3) {
      // The scale never matches the app exactly: a little garlic dries out or spoils.
      const p = (await openPeriod(addDays(mon, 6)))!;
      const done = await closeBooks(addDays(mon, 6), r2(p.systemRawKg - 0.8), r2(Math.max(0, p.systemPeeledKg - 0.6)));
      if (!done.ok) throw new Error(`Week ${i + 1}: ${done.message}`);
    }
  }
  // New stock bought today at a higher rate. Orders use it only after the older garlic is finished.
  const newRate = rawCostPerKg(112, s.mandiTaxPct, s.transportPerKg);
  await db.insert(t.purchases).values({ date: today, mandi: "Mandi 1", rawKg: 60, rate: 112, taxPct: s.mandiTaxPct, transportPerKg: s.transportPerKg, wastagePct: s.lossPct, rawCostPerKg: r2(newRate), peeledCostPerKg: r2(peeledCostPerKg(newRate, s.lossPct)), total: Math.round(newRate * 60), amountPaid: Math.round(newRate * 60) });
  await db.insert(t.cashEntries).values([
    { date: start, kind: "in", amount: 25000, note: "First money to start" },
    { date: addDays(start, 11), kind: "in", amount: 15000, note: "Added for more stock" },
    { date: addDays(today, -9), kind: "out", amount: 3000, note: "Taken home" },
  ]);
  await db.insert(t.expenses).values([
    { date: startOfMonth(today), category: "Rent", amount: 6000, recurring: true, note: "Sample" },
    { date: addDays(today, -12), category: "Electricity", amount: 1400, note: "Sample" },
    { date: addDays(today, -6), category: "Phone", amount: 300, note: "Sample" },
  ]);
  // Packing is typed per purchase. The last two are left empty, so you can try it.
  const bought = await db.select().from(t.purchases).orderBy(t.purchases.date);
  for (const [i, perKg] of [5.5, 5.8, 6].entries()) await db.update(t.purchases).set({ packingPerKg: perKg }).where(eq(t.purchases.id, bought[i].id));
  await syncPacking();
  const closed = await db.select().from(t.closings);
  for (const c of closed) console.log(`${c.fromDate} to ${c.toDate}: ratio ${c.ratioPct.toFixed(1)}%, real loss ${c.lossPct.toFixed(1)}%, garlic ${c.garlicPerKg.toFixed(2)}, labour ${c.labourPerKg.toFixed(2)}, peeled left ${c.closingPeeledKg.toFixed(1)}`);
  console.log(`Demo data is ready: ${bill - 1} orders. The login is at the top of scripts/seed-demo.ts.`);
  await (db as unknown as { $client: { close(): Promise<void> } }).$client.close();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
