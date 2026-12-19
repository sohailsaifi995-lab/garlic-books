import { q } from './db';

export type Settings = {
  packaging_per_kg: number;
  labour_per_kg: number;
  default_wastage_pct: number;
  default_mandi_tax_pct: number;
  monthly_fixed_cost: number;
};

export type Customer = { id: number; name: string; phone: string; phone2: string; address: string; type: string };

export type Purchase = {
  id: number; date: string; supplier: string; raw_kg: number; rate: number; mandi_tax_pct: number;
  transport: number; other_cost: number; wastage_pct: number; notes: string;
};

export type Expense = { id: number; date: string; category: string; amount: number; notes: string };

export type OrderRow = {
  id: number; date: string; customer_id: number | null; customer_name: string | null; customer_type: string | null;
  customer_phone: string | null; qty_text: string; kg: number; grade: string; amount: number; delivery_charge: number;
  delivery_cost: number; other_expense: number; received: number; payment_mode: string; notes: string;
};

export type Costs = {
  rawPerPeeledKg: number; // ₹ of raw garlic (incl. mandi tax, transport, wastage) per kg of peeled garlic
  packagingPerKg: number;
  labourPerKg: number;
  productCostPerKg: number; // raw + packaging + labour
  purchasedRawKg: number;
  producedPeeledKg: number;
  purchaseTotal: number;
  lastMandiRate: number;
};

export type Order = OrderRow & {
  revenue: number; rawCost: number; packLabourCost: number; goodsCost: number; directCost: number;
  profit: number; margin: number; pricePerKg: number; due: number;
};

export const purchaseTotal = (p: Pick<Purchase, 'raw_kg' | 'rate' | 'mandi_tax_pct' | 'transport' | 'other_cost'>) =>
  p.raw_kg * p.rate * (1 + p.mandi_tax_pct / 100) + p.transport + p.other_cost;
export const purchasePeeled = (p: Pick<Purchase, 'raw_kg' | 'wastage_pct'>) => p.raw_kg * (1 - p.wastage_pct / 100);

export async function getSettings(): Promise<Settings> {
  const rows = await q<{ key: string; value: number }>('select key, value from settings');
  const s: any = { packaging_per_kg: 0, labour_per_kg: 0, default_wastage_pct: 30, default_mandi_tax_pct: 0, monthly_fixed_cost: 0 };
  for (const r of rows) s[r.key] = r.value;
  return s;
}

export async function getPurchases(): Promise<Purchase[]> {
  return q<Purchase>('select * from purchases order by date desc, id desc');
}

export async function getCosts(settings?: Settings, purchases?: Purchase[]): Promise<Costs> {
  const s = settings ?? (await getSettings());
  const ps = purchases ?? (await getPurchases());
  let total = 0, raw = 0, peeled = 0;
  for (const p of ps) { total += purchaseTotal(p); raw += p.raw_kg; peeled += purchasePeeled(p); }
  const rawPerPeeledKg = peeled > 0 ? total / peeled : 0;
  return {
    rawPerPeeledKg,
    packagingPerKg: s.packaging_per_kg,
    labourPerKg: s.labour_per_kg,
    productCostPerKg: rawPerPeeledKg + s.packaging_per_kg + s.labour_per_kg,
    purchasedRawKg: raw,
    producedPeeledKg: peeled,
    purchaseTotal: total,
    lastMandiRate: ps[0]?.rate ?? 0,
  };
}

export function enrich(o: OrderRow, c: Costs): Order {
  const revenue = o.amount + o.delivery_charge;
  const rawCost = o.kg * c.rawPerPeeledKg;
  const packLabourCost = o.kg * (c.packagingPerKg + c.labourPerKg);
  const goodsCost = rawCost + packLabourCost;
  const directCost = goodsCost + o.delivery_cost + o.other_expense;
  const profit = revenue - directCost;
  return {
    ...o, revenue, rawCost, packLabourCost, goodsCost, directCost, profit,
    margin: revenue > 0 ? profit / revenue : profit < 0 ? -1 : 0,
    pricePerKg: o.kg > 0 ? o.amount / o.kg : 0,
    due: revenue - o.received,
  };
}

const ORDER_SELECT = `select o.*, c.name as customer_name, c.type as customer_type, c.phone as customer_phone
  from orders o left join customers c on c.id = o.customer_id`;

export async function getOrders(opts: { from?: string; to?: string; customerId?: number } = {}): Promise<OrderRow[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.from) { params.push(opts.from); where.push(`o.date >= $${params.length}`); }
  if (opts.to) { params.push(opts.to); where.push(`o.date <= $${params.length}`); }
  if (opts.customerId) { params.push(opts.customerId); where.push(`o.customer_id = $${params.length}`); }
  return q<OrderRow>(`${ORDER_SELECT} ${where.length ? 'where ' + where.join(' and ') : ''} order by o.date desc, o.id desc`, params);
}

export async function getOrder(id: number): Promise<OrderRow | null> {
  const r = await q<OrderRow>(`${ORDER_SELECT} where o.id = $1`, [id]);
  return r[0] ?? null;
}

export async function getCustomers(): Promise<Customer[]> {
  return q<Customer>('select id, name, phone, phone2, address, type from customers order by lower(name)');
}

export async function getExpenses(opts: { from?: string; to?: string } = {}): Promise<Expense[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.from) { params.push(opts.from); where.push(`date >= $${params.length}`); }
  if (opts.to) { params.push(opts.to); where.push(`date <= $${params.length}`); }
  return q<Expense>(`select * from expenses ${where.length ? 'where ' + where.join(' and ') : ''} order by date desc, id desc`, params);
}

// ---------- Periods ----------
export type Period = 'all' | 'month' | 'last-month' | '30d' | 'today';
export const PERIODS: { key: Period; label: string }[] = [
  { key: 'all', label: 'All time' },
  { key: 'month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'today', label: 'Today' },
];

export function todayIST(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function periodRange(p: Period): { from?: string; to?: string } {
  const t = todayIST();
  const [y, m] = t.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (p === 'today') return { from: t, to: t };
  if (p === 'month') return { from: `${y}-${pad(m)}-01`, to: t };
  if (p === 'last-month') {
    const ly = m === 1 ? y - 1 : y, lm = m === 1 ? 12 : m - 1;
    const last = new Date(Date.UTC(ly, lm, 0)).getUTCDate();
    return { from: `${ly}-${pad(lm)}-01`, to: `${ly}-${pad(lm)}-${pad(last)}` };
  }
  if (p === '30d') {
    const d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 29);
    return { from: d.toISOString().slice(0, 10), to: t };
  }
  return {};
}

// ---------- Business summary ----------
export async function getSummary(period: Period) {
  const settings = await getSettings();
  const purchases = await getPurchases();
  const costs = await getCosts(settings, purchases);
  const range = periodRange(period);
  const [allRows, expensesAll] = await Promise.all([getOrders(), getExpenses()]);
  const all = allRows.map((o) => enrich(o, costs));
  const inRange = (d: string) => (!range.from || d >= range.from) && (!range.to || d <= range.to);
  const orders = all.filter((o) => inRange(o.date));
  const expenses = expensesAll.filter((e) => inRange(e.date));

  const sum = (arr: Order[], f: (o: Order) => number) => arr.reduce((a, o) => a + f(o), 0);
  const kg = sum(orders, (o) => o.kg);
  const sales = sum(orders, (o) => o.amount);
  const deliveryCharges = sum(orders, (o) => o.delivery_charge);
  const revenue = sales + deliveryCharges;
  const rawCost = sum(orders, (o) => o.rawCost);
  const packagingCost = kg * costs.packagingPerKg;
  const labourCost = kg * costs.labourPerKg;
  const goodsCost = rawCost + packagingCost + labourCost;
  const grossProfit = revenue - goodsCost;
  const deliveryCost = sum(orders, (o) => o.delivery_cost);
  const otherOrderExp = sum(orders, (o) => o.other_expense);
  const fixedExpenses = expenses.reduce((a, e) => a + e.amount, 0);
  const expenseByCat: Record<string, number> = {};
  for (const e of expenses) expenseByCat[e.category] = (expenseByCat[e.category] ?? 0) + e.amount;
  const totalExpenses = deliveryCost + otherOrderExp + fixedExpenses;
  const netProfit = grossProfit - totalExpenses;

  // Stock & cash are always "as of today"
  const kgSoldAll = sum(all, (o) => o.kg);
  const stockKg = costs.producedPeeledKg - kgSoldAll;
  const stockValue = Math.max(stockKg, 0) * costs.rawPerPeeledKg;
  const cashIn = sum(all, (o) => o.received);
  const cashOut =
    costs.purchaseTotal + kgSoldAll * (costs.packagingPerKg + costs.labourPerKg) +
    sum(all, (o) => o.delivery_cost + o.other_expense) + expensesAll.reduce((a, e) => a + e.amount, 0);
  const pending = sum(all, (o) => Math.max(o.due, 0));

  const avgRevenuePerKg = kg > 0 ? revenue / kg : 0;
  const avgPricePerKg = kg > 0 ? sales / kg : 0;
  const deliveryCostPerKg = kg > 0 ? deliveryCost / kg : 0;
  const variableCostPerKg = costs.productCostPerKg + deliveryCostPerKg + (kg > 0 ? otherOrderExp / kg : 0);
  const marginPerKg = avgRevenuePerKg - variableCostPerKg;
  const breakEvenKgPerMonth = marginPerKg > 0 ? settings.monthly_fixed_cost / marginPerKg : null;

  // Daily chart – last 30 days
  const r30 = periodRange('30d');
  const daily: { date: string; revenue: number; profit: number; kg: number }[] = [];
  const start = new Date(r30.from + 'T00:00:00Z');
  for (let i = 0; i < 30; i++) {
    const d = new Date(start); d.setUTCDate(start.getUTCDate() + i);
    const ds = d.toISOString().slice(0, 10);
    const dayOrders = all.filter((o) => o.date === ds);
    daily.push({ date: ds, revenue: sum(dayOrders, (o) => o.revenue), profit: sum(dayOrders, (o) => o.profit), kg: sum(dayOrders, (o) => o.kg) });
  }

  // By customer type
  const byType: Record<string, { kg: number; revenue: number; profit: number; orders: number }> = {};
  for (const o of orders) {
    const t = o.customer_type ?? 'retail';
    byType[t] ??= { kg: 0, revenue: 0, profit: 0, orders: 0 };
    byType[t].kg += o.kg; byType[t].revenue += o.revenue; byType[t].profit += o.profit; byType[t].orders += 1;
  }

  const lossOrders = orders.filter((o) => o.profit < 0);

  return {
    period, range, settings, costs,
    orderCount: orders.length, kg, sales, deliveryCharges, revenue,
    rawCost, packagingCost, labourCost, goodsCost, grossProfit,
    deliveryCost, otherOrderExp, fixedExpenses, expenseByCat, totalExpenses, netProfit,
    stockKg, stockValue, cashIn, cashOut, netCash: cashIn - cashOut, pending,
    avgRevenuePerKg, avgPricePerKg, deliveryCostPerKg, variableCostPerKg, marginPerKg, breakEvenKgPerMonth,
    daily, byType, lossOrders, recent: all.slice(0, 5),
  };
}

export async function getCustomerStats() {
  const costs = await getCosts();
  const [customers, rows] = await Promise.all([getCustomers(), getOrders()]);
  const orders = rows.map((o) => enrich(o, costs));
  return customers.map((c) => {
    const os = orders.filter((o) => o.customer_id === c.id);
    return {
      ...c,
      orders: os.length,
      kg: os.reduce((a, o) => a + o.kg, 0),
      revenue: os.reduce((a, o) => a + o.revenue, 0),
      profit: os.reduce((a, o) => a + o.profit, 0),
      due: os.reduce((a, o) => a + Math.max(o.due, 0), 0),
      lastOrder: os[0]?.date ?? null,
    };
  });
}
