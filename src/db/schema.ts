import {
  pgSchema,
  serial,
  text,
  integer,
  doublePrecision,
  date,
  boolean,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import type { Lot } from "../lib/costing";

/** All Garlic Books tables live in their own schema, so they never clash with other apps in the same database. */
export const gb = pgSchema("garlic_books");

/** One row (id = 1) holding all app settings as JSON. */
export const settings = gb.table("settings", {
  id: integer("id").primaryKey(),
  data: jsonb("data").notNull().$type<Record<string, unknown>>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const users = gb.table("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  login: text("login").notNull().unique(), // phone number or email
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("staff"), // owner | staff
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const customers = gb.table(
  "customers",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone").notNull().unique(), // digits only
    altPhone: text("alt_phone").notNull().default(""),
    address: text("address").notNull().default(""),
    type: text("type").notNull().default("Home"),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("customers_name_idx").on(t.name)],
);

export const orders = gb.table(
  "orders",
  {
    id: serial("id").primaryKey(),
    billNo: integer("bill_no").notNull(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    date: date("date", { mode: "string" }).notNull(),
    kg: doublePrecision("kg").notNull(),
    rate: doublePrecision("rate").notNull(),
    deliveryCharge: doublePrecision("delivery_charge").notNull().default(0), // charged to customer
    deliveryCost: doublePrecision("delivery_cost").notNull().default(0), // what you pay for delivery
    b2b: boolean("b2b").notNull().default(false),
    garlicFixed: boolean("garlic_fixed").notNull().default(false), // cost typed for this order, closing keeps it
    labourFixed: boolean("labour_fixed").notNull().default(false),
    packingFixed: boolean("packing_fixed").notNull().default(false), // packing typed for this order, not taken from its purchase
    costStatus: text("cost_status").notNull().default("old"), // estimate | final | old (saved before weekly closing existed)
    garlicCostPerKg: doublePrecision("garlic_cost_per_kg").notNull(),
    packingPerKg: doublePrecision("packing_per_kg").notNull(),
    labourPerKg: doublePrecision("labour_per_kg").notNull(),
    payStatus: text("pay_status").notNull().default("paid"), // paid | later | part
    amountPaid: doublePrecision("amount_paid").notNull().default(0), // paid at the time of order
    deliveryDate: date("delivery_date", { mode: "string" }).notNull(),
    deliveryStatus: text("delivery_status").notNull().default("to_pack"), // to_pack | packed | out | delivered
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("orders_date_idx").on(t.date),
    index("orders_customer_idx").on(t.customerId),
    index("orders_delivery_idx").on(t.deliveryDate),
  ],
);

export const payments = gb.table("payments", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customers.id),
  date: date("date", { mode: "string" }).notNull(),
  amount: doublePrecision("amount").notNull(),
  method: text("method").notNull().default("UPI"),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const purchases = gb.table("purchases", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  mandi: text("mandi").notNull().default(""),
  rawKg: doublePrecision("raw_kg").notNull(),
  rate: doublePrecision("rate").notNull(),
  taxPct: doublePrecision("tax_pct").notNull(),
  transportPerKg: doublePrecision("transport_per_kg").notNull(),
  wastagePct: doublePrecision("wastage_pct").notNull(),
  rawCostPerKg: doublePrecision("raw_cost_per_kg").notNull(),
  peeledCostPerKg: doublePrecision("peeled_cost_per_kg").notNull(),
  total: doublePrecision("total").notNull(),
  amountPaid: doublePrecision("amount_paid").notNull(),
  packingPerKg: doublePrecision("packing_per_kg"), // ₹ per peeled kg, typed in Cash flow. Empty = not written yet
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const workers = gb.table("workers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
});

export const peelBatches = gb.table("peel_batches", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  workerId: integer("worker_id").references(() => workers.id),
  rawKg: doublePrecision("raw_kg").notNull(), // given for peeling
  peeledKg: doublePrecision("peeled_kg").notNull(),
  returnedKg: doublePrecision("returned_kg").notNull().default(0), // came back unpeeled
  repeat: boolean("repeat").notNull().default(false), // garlic that was given before
  pay: doublePrecision("pay").notNull().default(0), // what this work costs you
  labourRate: doublePrecision("labour_rate").notNull(),
  paid: boolean("paid").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const stockAdjustments = gb.table("stock_adjustments", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  kind: text("kind").notNull(), // raw | peeled
  kg: doublePrecision("kg").notNull(), // + adds, - removes
  note: text("note").notNull().default(""),
  closingId: integer("closing_id"), // set when a weekly closing made this correction
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** One row per closed week (or month). Everything dated inside it is locked. */
export const closings = gb.table("closings", {
  id: serial("id").primaryKey(),
  fromDate: date("from_date", { mode: "string" }).notNull(),
  toDate: date("to_date", { mode: "string" }).notNull().unique(),
  givenKg: doublePrecision("given_kg").notNull(),
  peeledKg: doublePrecision("peeled_kg").notNull(),
  rawUsedKg: doublePrecision("raw_used_kg").notNull(),
  lossKg: doublePrecision("loss_kg").notNull(),
  lossPct: doublePrecision("loss_pct").notNull(),
  ratioPct: doublePrecision("ratio_pct").notNull(),
  garlicPerKg: doublePrecision("garlic_per_kg").notNull(),
  labourPerKg: doublePrecision("labour_per_kg").notNull(),
  soldKg: doublePrecision("sold_kg").notNull(),
  labourPaid: doublePrecision("labour_paid").notNull().default(0),
  spoiledKg: doublePrecision("spoiled_kg").notNull(),
  spoilageCost: doublePrecision("spoilage_cost").notNull(),
  closingRawKg: doublePrecision("closing_raw_kg").notNull(),
  closingRawValue: doublePrecision("closing_raw_value").notNull(),
  rawLots: jsonb("raw_lots").$type<Lot[]>(), // what is left, purchase by purchase
  peeledLots: jsonb("peeled_lots").$type<Lot[]>(),
  closingPeeledKg: doublePrecision("closing_peeled_kg").notNull(),
  closingPeeledGarlic: doublePrecision("closing_peeled_garlic").notNull(),
  closingPeeledLabour: doublePrecision("closing_peeled_labour").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Money the owner puts into the business or takes out of it. */
export const cashEntries = gb.table("cash_entries", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  kind: text("kind").notNull(), // in | out
  amount: doublePrecision("amount").notNull(),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const expenses = gb.table(
  "expenses",
  {
    id: serial("id").primaryKey(),
    date: date("date", { mode: "string" }).notNull(),
    category: text("category").notNull(),
    amount: doublePrecision("amount").notNull(),
    note: text("note").notNull().default(""),
    recurring: boolean("recurring").notNull().default(false),
    recurringSourceId: integer("recurring_source_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("expenses_date_idx").on(t.date)],
);

export const mandiRates = gb.table("mandi_rates", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  mandi: text("mandi").notNull(),
  rate: doublePrecision("rate").notNull(),
  transportPerKg: doublePrecision("transport_per_kg").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Customer = typeof customers.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Purchase = typeof purchases.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type PeelBatch = typeof peelBatches.$inferSelect;
export type Closing = typeof closings.$inferSelect;
export type Worker = typeof workers.$inferSelect;
export type MandiRate = typeof mandiRates.$inferSelect;
export type User = typeof users.$inferSelect;
