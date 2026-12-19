import {
  pgTable,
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

/** One row (id = 1) holding all app settings as JSON. */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey(),
  data: jsonb("data").notNull().$type<Record<string, unknown>>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  login: text("login").notNull().unique(), // phone number or email
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("staff"), // owner | staff
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const customers = pgTable(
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

export const orders = pgTable(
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
    deliveryCost: doublePrecision("delivery_cost").notNull().default(0), // your own cost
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

export const payments = pgTable("payments", {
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

export const purchases = pgTable("purchases", {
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
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const workers = pgTable("workers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
});

export const peelBatches = pgTable("peel_batches", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  workerId: integer("worker_id").references(() => workers.id),
  rawKg: doublePrecision("raw_kg").notNull(),
  peeledKg: doublePrecision("peeled_kg").notNull(),
  labourRate: doublePrecision("labour_rate").notNull(),
  paid: boolean("paid").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const stockAdjustments = pgTable("stock_adjustments", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  kind: text("kind").notNull(), // raw | peeled
  kg: doublePrecision("kg").notNull(), // + adds, - removes
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const expenses = pgTable(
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

export const mandiRates = pgTable("mandi_rates", {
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
export type Worker = typeof workers.$inferSelect;
export type MandiRate = typeof mandiRates.$inferSelect;
export type User = typeof users.$inferSelect;
