import { enrich, getCosts, getCustomerStats, getExpenses, getOrders, getPurchases } from '@/lib/data';

export const dynamic = 'force-dynamic';

const csv = (rows: Record<string, unknown>[]) => {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) => { const s = v == null ? '' : typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\n');
};

export async function GET(req: Request) {
  const t = new URL(req.url).searchParams.get('t') ?? 'orders';
  let rows: Record<string, unknown>[] = [];
  if (t === 'orders') {
    const costs = await getCosts();
    rows = (await getOrders()).map((o) => enrich(o, costs)).map((o) => ({
      id: o.id, date: o.date, customer: o.customer_name, phone: o.customer_phone, type: o.customer_type, kg: o.kg, grade: o.grade,
      amount: o.amount, delivery_charge: o.delivery_charge, delivery_cost: o.delivery_cost, other_expense: o.other_expense,
      goods_cost: o.goodsCost, profit: o.profit, received: o.received, due: o.due, payment_mode: o.payment_mode, notes: o.notes,
    }));
  } else if (t === 'customers') rows = (await getCustomerStats()) as any;
  else if (t === 'purchases') rows = (await getPurchases()) as any;
  else if (t === 'expenses') rows = (await getExpenses()) as any;
  return new Response('\ufeff' + csv(rows), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="garlic-${t}.csv"` },
  });
}
