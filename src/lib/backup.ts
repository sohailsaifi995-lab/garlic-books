import "server-only";
import ExcelJS from "exceljs";
import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import {
  closings,
  customers,
  cashEntries,
  expenses,
  mandiRates,
  orders,
  payments,
  peelBatches,
  purchases,
  stockAdjustments,
  workers,
} from "@/db/schema";
import { orderTotals } from "./calc";
import { endOfMonth, startOfMonth, todayIST } from "./dates";
import { customerStats, profitBetween, stockLevels } from "./queries";
import { getSettings } from "./settings";

const GREEN = "FF1F5A3D";
const RUPEE = '"₹"#,##0.00';
const RUPEE0 = '"₹"#,##0';

type Col = { header: string; key: string; width?: number; money?: boolean; money0?: boolean; num?: boolean };

function addSheet(wb: ExcelJS.Workbook, name: string, cols: Col[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width ?? Math.max(12, c.header.length + 2) }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREEN } };
  head.alignment = { vertical: "middle" };
  head.height = 22;
  for (const r of rows) ws.addRow(r);
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    if (c.money) col.numFmt = RUPEE;
    if (c.money0) col.numFmt = RUPEE0;
    if (c.num) col.numFmt = "#,##0.##";
  });
  if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
}

/** One Excel file with every table, ready to open or restore from. */
export async function buildBackup(): Promise<{ buffer: Buffer; fileName: string }> {
  const db = await getDb();
  const s = await getSettings();
  const today = todayIST();
  const wb = new ExcelJS.Workbook();
  wb.creator = s.businessName;
  wb.created = new Date();

  const custRows = await db.select().from(customers).orderBy(asc(customers.name));
  const custById = new Map(custRows.map((c) => [c.id, c]));
  const orderRows = await db.select().from(orders).orderBy(asc(orders.date), asc(orders.id));
  const payRows = await db.select().from(payments).orderBy(asc(payments.date));
  const buyRows = await db.select().from(purchases).orderBy(asc(purchases.date));
  const team = await db.select().from(workers).orderBy(asc(workers.name));
  const teamById = new Map(team.map((w) => [w.id, w.name]));
  const batchRows = await db.select().from(peelBatches).orderBy(asc(peelBatches.date));
  const closingRows = await db.select().from(closings).orderBy(asc(closings.toDate));
  const cashRows = await db.select().from(cashEntries).orderBy(asc(cashEntries.date));
  const expRows = await db.select().from(expenses).orderBy(asc(expenses.date));
  const rateRows = await db.select().from(mandiRates).orderBy(asc(mandiRates.date));
  const adjRows = await db.select().from(stockAdjustments).orderBy(asc(stockAdjustments.date));
  const stats = await customerStats();
  const stock = await stockLevels();
  const month = await profitBetween(startOfMonth(today), endOfMonth(today));

  // Summary
  const sum = wb.addWorksheet("Summary");
  sum.columns = [{ width: 34 }, { width: 22 }];
  const lines: [string, string | number, string?][] = [
    [s.businessName, ""],
    ["Backup date", today],
    ["", ""],
    ["Peeled stock (kg)", Math.round(stock.peeled * 100) / 100],
    ["Raw stock (kg)", Math.round(stock.raw * 100) / 100],
    ["", ""],
    ["This month: sales", Math.round(month.sales), "money"],
    ["This month: kg sold", Math.round(month.kg * 100) / 100],
    ["This month: profit after all costs", Math.round(month.profit), "money"],
    ["Customers owe you", Math.round(stats.reduce((a, c) => a + Math.max(0, c.owes), 0)), "money"],
    ["", ""],
    ["Customers", custRows.length],
    ["Orders (all time)", orderRows.length],
    ["Purchases (all time)", buyRows.length],
  ];
  lines.forEach(([a, b, f], i) => {
    const row = sum.getRow(i + 1);
    row.getCell(1).value = a;
    row.getCell(2).value = b;
    if (f === "money") row.getCell(2).numFmt = RUPEE0;
  });
  sum.getRow(1).font = { bold: true, size: 16, color: { argb: GREEN } };

  addSheet(
    wb,
    "Orders",
    [
      { header: "Bill No", key: "billNo", width: 9 },
      { header: "Date", key: "date", width: 12 },
      { header: "Customer", key: "customer", width: 26 },
      { header: "Phone", key: "phone", width: 14 },
      { header: "Type", key: "type" },
      { header: "Kg", key: "kg", num: true, width: 8 },
      { header: "Rate per kg", key: "rate", money: true },
      { header: "Delivery charged", key: "deliveryCharge", money: true, width: 16 },
      { header: "Amount", key: "amount", money: true },
      { header: "Paid at order", key: "paid", money: true, width: 14 },
      { header: "Payment", key: "payStatus" },
      { header: "Delivery date", key: "deliveryDate", width: 14 },
      { header: "Delivery status", key: "deliveryStatus", width: 15 },
      { header: "Garlic cost per kg", key: "garlic", money: true, width: 17 },
      { header: "Packing per kg", key: "packing", money: true, width: 14 },
      { header: "Labour per kg", key: "labour", money: true, width: 14 },
      { header: "Your delivery cost", key: "deliveryCost", money: true, width: 17 },
      { header: "Profit", key: "profit", money: true },
      { header: "Notes", key: "notes", width: 24 },
    ],
    orderRows.map((o) => {
      const c = custById.get(o.customerId);
      const t = orderTotals(o);
      return {
        billNo: o.billNo,
        date: o.date,
        customer: c?.name ?? "",
        phone: c?.phone ?? "",
        type: c?.type ?? "",
        kg: o.kg,
        rate: o.rate,
        deliveryCharge: o.deliveryCharge,
        amount: t.sale,
        paid: o.amountPaid,
        payStatus: o.payStatus,
        deliveryDate: o.deliveryDate,
        deliveryStatus: o.deliveryStatus,
        garlic: o.garlicCostPerKg,
        packing: o.packingPerKg,
        labour: o.labourPerKg,
        deliveryCost: o.deliveryCost,
        profit: Math.round(t.profit * 100) / 100,
        notes: o.notes,
      };
    }),
  );

  addSheet(
    wb,
    "Customers",
    [
      { header: "Name", key: "name", width: 26 },
      { header: "Phone", key: "phone", width: 14 },
      { header: "Other phone", key: "altPhone", width: 14 },
      { header: "Address", key: "address", width: 36 },
      { header: "Type", key: "type" },
      { header: "Orders", key: "orders", width: 9 },
      { header: "Kg bought", key: "kg", num: true },
      { header: "Total sales", key: "sales", money0: true },
      { header: "Your profit", key: "profit", money0: true },
      { header: "Owes you", key: "owes", money0: true },
      { header: "Orders every (days)", key: "gap", width: 18 },
      { header: "Last order", key: "last" },
      { header: "Notes", key: "notes", width: 24 },
    ],
    stats.map((c) => ({
      name: c.name,
      phone: c.phone,
      altPhone: c.altPhone,
      address: c.address,
      type: c.type,
      orders: c.orderCount,
      kg: c.kg,
      sales: Math.round(c.sales),
      profit: Math.round(c.profit),
      owes: Math.round(Math.max(0, c.owes)),
      gap: c.avgGap ?? "",
      last: c.lastDate ?? "",
      notes: c.notes,
    })),
  );

  addSheet(
    wb,
    "Payments received",
    [
      { header: "Date", key: "date" },
      { header: "Customer", key: "customer", width: 26 },
      { header: "Amount", key: "amount", money: true },
      { header: "How", key: "method" },
      { header: "Note", key: "note", width: 24 },
    ],
    payRows.map((p) => ({ date: p.date, customer: custById.get(p.customerId)?.name ?? "", amount: p.amount, method: p.method, note: p.note })),
  );

  addSheet(
    wb,
    "Purchases",
    [
      { header: "Date", key: "date" },
      { header: "Mandi", key: "mandi", width: 18 },
      { header: "Raw kg", key: "rawKg", num: true },
      { header: "Mandi rate", key: "rate", money: true },
      { header: "Tax %", key: "taxPct", num: true, width: 8 },
      { header: "Transport per kg", key: "transportPerKg", money: true, width: 16 },
      { header: "Wastage %", key: "wastagePct", num: true, width: 11 },
      { header: "Raw cost per kg", key: "rawCostPerKg", money: true, width: 16 },
      { header: "Peeled cost per kg", key: "peeledCostPerKg", money: true, width: 18 },
      { header: "Packing per kg", key: "packingPerKg", money: true, width: 14 },
      { header: "Total", key: "total", money0: true },
      { header: "Paid", key: "amountPaid", money0: true },
      { header: "Notes", key: "notes", width: 24 },
    ],
    buyRows,
  );

  addSheet(
    wb,
    "Peeling & labour",
    [
      { header: "Date", key: "date" },
      { header: "Worker", key: "worker", width: 18 },
      { header: "Given kg", key: "rawKg", num: true },
      { header: "Peeled kg", key: "peeledKg", num: true },
      { header: "Returned kg", key: "returnedKg", num: true, width: 12 },
      { header: "Ratio %", key: "ratio", num: true, width: 11 },
      { header: "Rate per kg", key: "labourRate", money: true },
      { header: "Pay", key: "pay", money: true },
      { header: "Paid", key: "paid", width: 8 },
    ],
    batchRows.map((b) => ({
      date: b.date,
      worker: b.workerId ? teamById.get(b.workerId) ?? "" : "",
      rawKg: b.rawKg,
      peeledKg: b.peeledKg,
      returnedKg: b.returnedKg,
      ratio: b.rawKg ? Math.round((b.peeledKg / b.rawKg) * 1000) / 10 : "",
      labourRate: b.labourRate,
      pay: b.pay,
      paid: b.paid ? "Yes" : "No",
    })),
  );

  addSheet(
    wb,
    "Weekly closings",
    [
      { header: "From", key: "fromDate" },
      { header: "To", key: "toDate" },
      { header: "Given kg", key: "givenKg", num: true },
      { header: "Peeled kg", key: "peeledKg", num: true },
      { header: "Garlic used kg", key: "rawUsedKg", num: true, width: 15 },
      { header: "Ratio %", key: "ratioPct", num: true },
      { header: "Real loss %", key: "lossPct", num: true, width: 12 },
      { header: "Garlic per kg", key: "garlicPerKg", money: true, width: 14 },
      { header: "Labour per kg", key: "labourPerKg", money: true, width: 14 },
      { header: "Labour paid", key: "labourPaid", money: true, width: 13 },
      { header: "Spoiled kg", key: "spoiledKg", num: true },
      { header: "Unpeeled left kg", key: "closingRawKg", num: true, width: 16 },
      { header: "Peeled left kg", key: "closingPeeledKg", num: true, width: 15 },
    ],
    closingRows,
  );

  addSheet(
    wb,
    "Expenses",
    [
      { header: "Date", key: "date" },
      { header: "What for", key: "category", width: 18 },
      { header: "Amount", key: "amount", money: true },
      { header: "Note", key: "note", width: 28 },
      { header: "Repeats monthly", key: "recurring", width: 16 },
    ],
    expRows.map((e) => ({ ...e, recurring: e.recurring || e.recurringSourceId ? "Yes" : "No" })),
  );

  addSheet(
    wb,
    "Money in and out",
    [
      { header: "Date", key: "date" },
      { header: "In or out", key: "kind", width: 14 },
      { header: "Amount", key: "amount", money: true },
      { header: "Note", key: "note", width: 28 },
    ],
    cashRows.map((c) => ({ ...c, kind: c.kind === "in" ? "Put in" : "Taken out" })),
  );

  addSheet(
    wb,
    "Mandi rates",
    [
      { header: "Date", key: "date" },
      { header: "Mandi", key: "mandi", width: 18 },
      { header: "Rate", key: "rate", money: true },
      { header: "Transport per kg", key: "transportPerKg", money: true, width: 16 },
    ],
    rateRows,
  );

  addSheet(
    wb,
    "Stock corrections",
    [
      { header: "Date", key: "date" },
      { header: "Stock", key: "kind" },
      { header: "Kg (+/−)", key: "kg", num: true },
      { header: "Reason", key: "note", width: 30 },
    ],
    adjRows,
  );

  addSheet(
    wb,
    "Workers",
    [
      { header: "Name", key: "name", width: 20 },
      { header: "Still working", key: "active", width: 14 },
    ],
    team.map((w) => ({ name: w.name, active: w.active ? "Yes" : "No" })),
  );

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  const safe = s.businessName.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "Garlic-Books";
  return { buffer, fileName: `${safe}-Backup-${today}.xlsx` };
}
