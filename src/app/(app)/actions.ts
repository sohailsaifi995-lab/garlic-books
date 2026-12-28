"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  cashEntries,
  customers,
  expenses,
  mandiRates,
  orders,
  payments,
  peelBatches,
  purchases,
  stockAdjustments,
  users,
  workers,
} from "@/db/schema";
import { LOGIN_REQUIRED } from "@/lib/access";
import { requireOwner, requireUser } from "@/lib/auth";
import { peeledCostPerKg, rawCostPerKg } from "@/lib/calc";
import { batchPay, costFromLots } from "@/lib/costing";
import { closeBooks, lockedMessage, undoLastClosing } from "@/lib/closing";
import { isDate, todayIST } from "@/lib/dates";
import { cleanPhone, num, round2, str } from "@/lib/format";
import { currentCosts, customerStats, nextBillNo, syncPacking } from "@/lib/queries";
import { deleteAllEntries } from "@/lib/reset";
import { getSettings, saveSettings, type AppSettings } from "@/lib/settings";
import type { ActionState } from "@/components/action-form";

const done = (message: string): ActionState => ({ ok: true, message, at: Date.now() });
const fail = (message: string): ActionState => ({ ok: false, message, at: Date.now() });
const refresh = () => revalidatePath("/", "layout");
/** After purchases, orders or stock change: each order takes the packing cost of the garlic it came from. */
const stockChanged = async () => {
  await syncPacking();
  refresh();
};
const dateOr = (v: FormDataEntryValue | null) => {
  const s = str(v);
  return isDate(s) ? s : todayIST();
};

/* ---------- Customers & orders ---------- */

export async function lookupCustomer(phoneRaw: string) {
  await requireUser();
  const phone = cleanPhone(phoneRaw);
  if (phone.length < 10) return null;
  const db = await getDb();
  const [c] = await db.select().from(customers).where(eq(customers.phone, phone));
  if (!c) return null;
  const stats = (await customerStats()).find((x) => x.id === c.id);
  const [last] = await db.select().from(orders).where(eq(orders.customerId, c.id)).orderBy(desc(orders.date), desc(orders.id)).limit(1);
  return {
    id: c.id,
    name: c.name,
    altPhone: c.altPhone,
    address: c.address,
    type: c.type,
    orderCount: stats?.orderCount ?? 0,
    owes: stats?.owes ?? 0,
    usualRate: stats?.usualRate ?? null,
    last: last ? { date: last.date, kg: last.kg, rate: last.rate } : null,
  };
}

export async function createOrder(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const db = await getDb();
  const s = await getSettings();
  const phone = cleanPhone(str(fd.get("phone")));
  const name = str(fd.get("name"));
  const kgVal = num(fd.get("kg"));
  const rate = num(fd.get("rate"));
  if (phone.length < 10) return fail("Please enter a 10-digit phone number.");
  if (!name) return fail("Please enter the customer's name.");
  if (kgVal <= 0) return fail("Please enter how many kg.");
  if (rate <= 0) return fail("Please enter the rate per kg.");
  const date = dateOr(fd.get("date"));
  const locked = await lockedMessage(date);
  if (locked) return fail(locked);

  const type = str(fd.get("type")) || s.customerTypes[0] || "Home";
  const details = {
    name,
    altPhone: cleanPhone(str(fd.get("altPhone"))),
    address: str(fd.get("address")),
    type,
  };
  let [c] = await db.select().from(customers).where(eq(customers.phone, phone));
  if (c) {
    [c] = await db.update(customers).set(details).where(eq(customers.id, c.id)).returning();
  } else {
    [c] = await db.insert(customers).values({ phone, ...details }).returning();
  }

  const costs = await currentCosts(s);
  const total = kgVal * rate; // delivery is free for the customer
  const payStatus = ["paid", "later", "part"].includes(str(fd.get("payStatus"))) ? str(fd.get("payStatus")) : "paid";
  const amountPaid = payStatus === "paid" ? total : payStatus === "later" ? 0 : Math.min(total, num(fd.get("amountPaid")));
  const b2b = s.b2bTypes.includes(type);
  // Only the owner sees costs, so only the owner can set them.
  const own = (key: string) => (user.role === "owner" ? ownCost(fd, key) : null);
  const ownGarlic = own("garlicCost");
  const ownLabour = own("labourCost");
  const ownPacking = own("packingCost");
  const [o] = await db
    .insert(orders)
    .values({
      billNo: await nextBillNo(),
      customerId: c.id,
      date,
      kg: kgVal,
      rate,
      b2b,
      costStatus: "estimate",
      deliveryCost: ownCost(fd, "deliveryCost") ?? s.deliveryCostPerOrder,
      garlicCostPerKg: round2(ownGarlic ?? costFromLots(costs.lots, kgVal)),
      packingPerKg: round2(ownPacking ?? costs.packing),
      packingFixed: ownPacking !== null,
      labourPerKg: round2(ownLabour ?? costs.labour),
      garlicFixed: ownGarlic !== null,
      labourFixed: ownLabour !== null,
      payStatus,
      amountPaid,
      deliveryDate: dateOr(fd.get("deliveryDate")),
      deliveryStatus: "to_pack",
      notes: str(fd.get("notes")),
    })
    .returning();
  await stockChanged();
  redirect(`/orders/${o.id}?new=1`);
}

export async function deleteOrder(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  const id = num(fd.get("id"));
  const [o] = await db.select({ date: orders.date }).from(orders).where(eq(orders.id, id));
  if (o && (await lockedMessage(o.date))) redirect(`/orders/${id}?locked=1`);
  await db.delete(orders).where(eq(orders.id, id));
  await stockChanged();
  redirect("/orders");
}

export async function setDeliveryStatus(fd: FormData) {
  await requireUser();
  const status = str(fd.get("status"));
  if (!["to_pack", "packed", "out", "delivered"].includes(status)) return;
  const db = await getDb();
  await db.update(orders).set({ deliveryStatus: status }).where(eq(orders.id, num(fd.get("id"))));
  refresh();
}

export async function updateCustomer(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireUser();
  const db = await getDb();
  const id = num(fd.get("id"));
  const phone = cleanPhone(str(fd.get("phone")));
  if (phone.length < 10) return fail("Phone number needs 10 digits.");
  const [clash] = await db.select().from(customers).where(eq(customers.phone, phone));
  if (clash && clash.id !== id) return fail(`That number already belongs to ${clash.name}.`);
  await db
    .update(customers)
    .set({
      name: str(fd.get("name")),
      phone,
      altPhone: cleanPhone(str(fd.get("altPhone"))),
      address: str(fd.get("address")),
      type: str(fd.get("type")),
      notes: str(fd.get("notes")),
    })
    .where(eq(customers.id, id));
  refresh();
  return done("Saved.");
}

/* ---------- Payments ---------- */

export async function recordPayment(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  const amount = num(fd.get("amount"));
  const customerId = num(fd.get("customerId"));
  if (!customerId) return fail("Pick a customer.");
  if (amount <= 0) return fail("Enter the amount you got.");
  const db = await getDb();
  await db.insert(payments).values({
    customerId,
    amount,
    date: dateOr(fd.get("date")),
    method: str(fd.get("method")) || "UPI",
    note: str(fd.get("note")),
  });
  refresh();
  return done("Payment saved.");
}

export async function deletePayment(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  await db.delete(payments).where(eq(payments.id, num(fd.get("id"))));
  refresh();
}

/* ---------- Stock ---------- */

export async function addPurchase(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireUser();
  const rawKg = num(fd.get("rawKg"));
  const rate = num(fd.get("rate"));
  if (rawKg <= 0 || rate <= 0) return fail("Enter kg bought and the mandi rate.");
  const taxPct = num(fd.get("taxPct"));
  const transportPerKg = num(fd.get("transportPerKg"));
  const wastagePct = num(fd.get("wastagePct"));
  if (wastagePct < 0 || wastagePct >= 100) return fail("Loss must be between 0 and 99%.");
  const locked = await lockedMessage(dateOr(fd.get("date")));
  if (locked) return fail(locked);
  const raw = rawCostPerKg(rate, taxPct, transportPerKg);
  const total = Math.round(raw * rawKg);
  const paidRaw = str(fd.get("amountPaid"));
  const db = await getDb();
  await db.insert(purchases).values({
    date: dateOr(fd.get("date")),
    mandi: str(fd.get("mandi")),
    rawKg,
    rate,
    taxPct,
    transportPerKg,
    wastagePct,
    rawCostPerKg: round2(raw),
    peeledCostPerKg: round2(peeledCostPerKg(raw, wastagePct)),
    total,
    amountPaid: paidRaw === "" ? total : Math.min(total, num(paidRaw)),
    notes: str(fd.get("notes")),
  });
  await stockChanged();
  return done("Purchase saved and added to raw stock.");
}

export async function deletePurchase(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  const id = num(fd.get("id"));
  const [p] = await db.select({ date: purchases.date }).from(purchases).where(eq(purchases.id, id));
  if (p && (await lockedMessage(p.date))) redirect("/closing?locked=1");
  await db.delete(purchases).where(eq(purchases.id, id));
  await stockChanged();
}

export async function markPurchasePaid(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  const id = num(fd.get("id"));
  const [p] = await db.select().from(purchases).where(eq(purchases.id, id));
  if (p) await db.update(purchases).set({ amountPaid: p.total }).where(eq(purchases.id, id));
  refresh();
}

/** The packing cost you paid for one purchase, per peeled kg. */
export async function setPurchasePacking(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  const packingPerKg = ownCost(fd, "packingPerKg");
  if (packingPerKg === null) return fail("Type the packing cost per kg. Type 0 if you paid nothing.");
  const db = await getDb();
  const [p] = await db.update(purchases).set({ packingPerKg }).where(eq(purchases.id, num(fd.get("id")))).returning();
  if (!p) return fail("That purchase was not found.");
  await stockChanged();
  return done("Packing cost saved.");
}

export async function addPeelBatch(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireUser();
  const rawKg = num(fd.get("rawKg"));
  const peeledKg = num(fd.get("peeledKg"));
  const returnedKg = Math.max(0, num(fd.get("returnedKg")));
  const repeat = str(fd.get("repeat")) === "1";
  const date = dateOr(fd.get("date"));
  if (rawKg <= 0 || peeledKg <= 0) return fail("Enter kg given and peeled kg you got.");
  if (peeledKg + returnedKg > rawKg + 0.001) return fail("Peeled + returned can't be more than the kg you gave.");
  const locked = await lockedMessage(date);
  if (locked) return fail(locked);
  const s = await getSettings();
  const workerId = num(fd.get("workerId")) || null;
  const labourRate = ownCost(fd, "labourRate") ?? s.labourPerKg;
  const db = await getDb();
  await db.insert(peelBatches).values({
    date,
    workerId,
    rawKg,
    peeledKg,
    returnedKg,
    repeat,
    labourRate,
    pay: round2(batchPay(peeledKg, labourRate)),
  });
  await stockChanged();
  return done(`Saved. Peeling ratio ${Math.round((peeledKg / rawKg) * 100)}%. ${returnedKg} kg is back in raw stock.`);
}

export async function deleteBatch(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  const id = num(fd.get("id"));
  const [b] = await db.select({ date: peelBatches.date }).from(peelBatches).where(eq(peelBatches.id, id));
  if (b && (await lockedMessage(b.date))) redirect("/closing?locked=1");
  await db.delete(peelBatches).where(eq(peelBatches.id, id));
  await stockChanged();
}

export async function addStockAdjustment(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  const kind = str(fd.get("kind")) === "raw" ? "raw" : "peeled";
  const kgVal = num(fd.get("kg"));
  if (!kgVal) return fail("Enter kg to add (or minus kg to remove).");
  const locked = await lockedMessage(dateOr(fd.get("date")));
  if (locked) return fail(locked);
  const db = await getDb();
  await db.insert(stockAdjustments).values({ date: dateOr(fd.get("date")), kind, kg: kgVal, note: str(fd.get("note")) });
  await stockChanged();
  return done("Stock corrected.");
}

/** Typed cost for one order. Empty = use the normal cost; 0 is a real answer. */
function ownCost(fd: FormData, key: string): number | null {
  const v = str(fd.get(key));
  return v === "" ? null : Math.max(0, num(v));
}

export async function updateOrderCosts(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  const db = await getDb();
  const [o] = await db.select().from(orders).where(eq(orders.id, num(fd.get("id"))));
  if (!o) return fail("Order not found.");
  const locked = await lockedMessage(o.date);
  if (locked) return fail(locked);
  const usual = await currentCosts(await getSettings());
  const garlic = ownCost(fd, "garlicCost");
  const labour = ownCost(fd, "labourCost");
  const packing = ownCost(fd, "packingCost");
  await db
    .update(orders)
    .set({
      garlicFixed: garlic !== null,
      labourFixed: labour !== null,
      garlicCostPerKg: garlic ?? (o.garlicFixed ? round2(usual.garlic) : o.garlicCostPerKg),
      labourPerKg: labour ?? (o.labourFixed ? round2(usual.labour) : o.labourPerKg),
      packingFixed: packing !== null,
      packingPerKg: packing ?? o.packingPerKg,
      deliveryCost: ownCost(fd, "deliveryCost") ?? o.deliveryCost,
    })
    .where(eq(orders.id, o.id));
  await stockChanged();
  return done("Costs saved for this order.");
}

/* ---------- Cash: money the owner puts in or takes out ---------- */

export async function addCashEntry(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  const amount = num(fd.get("amount"));
  if (amount <= 0) return fail("Please enter an amount.");
  const kind = str(fd.get("kind")) === "out" ? "out" : "in";
  const db = await getDb();
  await db.insert(cashEntries).values({ date: dateOr(fd.get("date")), kind, amount, note: str(fd.get("note")) });
  refresh();
  return done(kind === "in" ? "Saved. Money added to the business." : "Saved. Money taken out.");
}

export async function deleteCashEntry(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  await db.delete(cashEntries).where(eq(cashEntries.id, num(fd.get("id"))));
  refresh();
}

/* ---------- Weekly closing ---------- */

export async function closeWeek(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  if (!str(fd.get("closingRawKg")) || !str(fd.get("closingPeeledKg"))) return fail("Weigh and enter both: unpeeled left and peeled left.");
  const r = await closeBooks(str(fd.get("to")), num(fd.get("closingRawKg")), num(fd.get("closingPeeledKg")), str(fd.get("labourPaid")) ? num(fd.get("labourPaid")) : undefined);
  if (r.ok) await stockChanged();
  return r.ok ? done(r.message) : fail(r.message);
}

export async function undoClosing() {
  await requireOwner();
  await undoLastClosing();
  await stockChanged();
}

/* ---------- Expenses ---------- */

export async function addExpense(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  const amount = num(fd.get("amount"));
  if (amount <= 0) return fail("Enter the amount.");
  const db = await getDb();
  const category = str(fd.get("category")) || "Other";
  if (fd.get("recurring") === "on") {
    const [already] = await db
      .select({ id: expenses.id })
      .from(expenses)
      .where(and(eq(expenses.recurring, true), eq(expenses.category, category)));
    if (already) return fail(`${category} already repeats every month. Stop the old one first if the amount changed.`);
  }
  await db.insert(expenses).values({
    date: dateOr(fd.get("date")),
    category,
    amount,
    note: str(fd.get("note")),
    recurring: fd.get("recurring") === "on",
  });
  refresh();
  return done("Expense saved.");
}

export async function deleteExpense(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  const id = num(fd.get("id"));
  await db.delete(expenses).where(eq(expenses.id, id));
  refresh();
}

export async function stopRecurring(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  await db.update(expenses).set({ recurring: false }).where(eq(expenses.id, num(fd.get("id"))));
  refresh();
}

/* ---------- Mandi rates ---------- */

export async function addMandiRate(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  const mandi = str(fd.get("mandi"));
  const rate = num(fd.get("rate"));
  if (!mandi || rate <= 0) return fail("Enter the mandi name and rate.");
  const db = await getDb();
  await db.insert(mandiRates).values({
    date: dateOr(fd.get("date")),
    mandi,
    rate,
    transportPerKg: num(fd.get("transportPerKg")),
  });
  refresh();
  return done("Rate saved.");
}

export async function deleteMandiRate(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  await db.delete(mandiRates).where(eq(mandiRates.id, num(fd.get("id"))));
  refresh();
}

/* ---------- Labour ---------- */

export async function addWorker(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireUser();
  const name = str(fd.get("name"));
  if (!name) return fail("Enter a name.");
  const db = await getDb();
  await db.insert(workers).values({ name });
  refresh();
  return done(`${name} added.`);
}

export async function setWorkerActive(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  await db
    .update(workers)
    .set({ active: str(fd.get("active")) === "1" })
    .where(eq(workers.id, num(fd.get("id"))));
  refresh();
}

export async function markWorkerPaid(fd: FormData) {
  await requireOwner();
  const db = await getDb();
  const from = str(fd.get("from"));
  const to = str(fd.get("to"));
  const workerId = num(fd.get("workerId"));
  if (!isDate(from) || !isDate(to)) return;
  await db
    .update(peelBatches)
    .set({ paid: true })
    .where(and(eq(peelBatches.workerId, workerId), gte(peelBatches.date, from), lte(peelBatches.date, to)));
  refresh();
}

/* ---------- Settings ---------- */

const NUM_KEYS: (keyof AppSettings)[] = [
  "packetSizeKg",
  "labourPerKg",
  "usualPrice",
  "deliveryCostPerOrder",
  "peelRatioPct",
  "coverDays",
  "mandiTaxPct",
  "transportPerKg",
  "lossPct",
  "targetMarginPct",
  "lowStockKg",
  "dailyKg",
  "reminderDays",
  "creditLimit",
];
const TEXT_KEYS: (keyof AppSettings)[] = ["businessName", "businessPhone", "city", "upiId", "billNote"];

export async function saveSettingsForm(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  const patch: Record<string, unknown> = {};
  for (const k of NUM_KEYS) if (fd.has(k)) patch[k] = num(fd.get(k));
  for (const k of TEXT_KEYS) if (fd.has(k)) patch[k] = str(fd.get(k));
  if (patch.packetSizeKg !== undefined && Number(patch.packetSizeKg) <= 0) return fail("Packet size must be more than 0.");
  if (patch.lossPct !== undefined && (Number(patch.lossPct) < 0 || Number(patch.lossPct) >= 100)) return fail("Loss must be between 0 and 99%.");
  if (patch.peelRatioPct !== undefined && (Number(patch.peelRatioPct) <= 0 || Number(patch.peelRatioPct) > 100)) return fail("Peeling ratio must be between 1 and 100%.");
  await saveSettings(patch as Partial<AppSettings>);
  refresh();
  return done("Saved.");
}

export async function deleteEverything(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  if (str(fd.get("word")).trim().toUpperCase() !== "DELETE") return fail("Nothing was deleted. Type the word DELETE to confirm.");
  await deleteAllEntries();
  refresh();
  return done("All entries are deleted. You can start fresh.");
}

export async function setShowGraphs(fd: FormData) {
  await requireOwner();
  await saveSettings({ showGraphs: str(fd.get("value")) === "1" });
  refresh();
}

export async function toggleB2B(fd: FormData) {
  await requireOwner();
  const t = str(fd.get("type"));
  const s = await getSettings();
  await saveSettings({ b2bTypes: s.b2bTypes.includes(t) ? s.b2bTypes.filter((x) => x !== t) : [...s.b2bTypes, t] });
  refresh();
}

export async function addCustomerType(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  const t = str(fd.get("type"));
  if (!t) return fail("Type a name, like Restaurant.");
  const s = await getSettings();
  if (s.customerTypes.some((x) => x.toLowerCase() === t.toLowerCase())) return fail("Already there.");
  await saveSettings({ customerTypes: [...s.customerTypes, t] });
  refresh();
  return done(`${t} added.`);
}

export async function removeCustomerType(fd: FormData) {
  await requireOwner();
  const t = str(fd.get("type"));
  const s = await getSettings();
  if (s.customerTypes.length <= 1) return;
  await saveSettings({ customerTypes: s.customerTypes.filter((x) => x !== t) });
  refresh();
}

export async function addStaff(_: ActionState, fd: FormData): Promise<ActionState> {
  if (!LOGIN_REQUIRED) return fail("Logins are switched off.");
  await requireOwner();
  const name = str(fd.get("name"));
  const raw = str(fd.get("login")).toLowerCase();
  const login = raw.includes("@") ? raw : cleanPhone(raw);
  const password = str(fd.get("password"));
  if (!name || !login) return fail("Enter name and phone number or email.");
  if (password.length < 6) return fail("Password needs at least 6 characters.");
  const db = await getDb();
  const [exists] = await db.select().from(users).where(eq(users.login, login));
  if (exists) return fail("Someone already uses that login.");
  await db.insert(users).values({
    name,
    login,
    passwordHash: await bcrypt.hash(password, 10),
    role: str(fd.get("role")) === "owner" ? "owner" : "staff",
  });
  refresh();
  return done(`${name} can now log in.`);
}

export async function removeUser(fd: FormData) {
  if (!LOGIN_REQUIRED) return;
  const me = await requireOwner();
  const id = num(fd.get("id"));
  if (id === me.id) return;
  const db = await getDb();
  const [{ owners }] = await db.select({ owners: sql<number>`count(*)` }).from(users).where(eq(users.role, "owner"));
  const [target] = await db.select().from(users).where(eq(users.id, id));
  if (target?.role === "owner" && Number(owners) <= 1) return;
  await db.delete(users).where(eq(users.id, id));
  refresh();
}

export async function changePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  if (!LOGIN_REQUIRED) return fail("Logins are switched off.");
  const me = await requireUser();
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, me.id));
  if (!u || !(await bcrypt.compare(str(fd.get("current")), u.passwordHash))) return fail("Current password is wrong.");
  const next = str(fd.get("next"));
  if (next.length < 6) return fail("New password needs at least 6 characters.");
  await db.update(users).set({ passwordHash: await bcrypt.hash(next, 10) }).where(eq(users.id, me.id));
  return done("Password changed.");
}

/* ---------- Google Drive ---------- */

export async function backupNow(_: ActionState, _fd: FormData): Promise<ActionState> {
  void _fd;
  await requireOwner();
  const { runDriveBackup } = await import("@/lib/google");
  const r = await runDriveBackup(true);
  refresh();
  return r.ok ? done(r.message) : fail(r.message);
}

export async function disconnectGoogle(fd: FormData) {
  void fd;
  await requireOwner();
  const { disconnectDrive } = await import("@/lib/google");
  await disconnectDrive();
  refresh();
}
