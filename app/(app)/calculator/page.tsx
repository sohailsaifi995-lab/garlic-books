import { getOrders, getPurchases, getSettings } from '@/lib/data';
import { PageHeader } from '@/components/ui';
import Calculator from '@/components/Calculator';

export default async function CalcPage() {
  const [s, purchases, orders] = await Promise.all([getSettings(), getPurchases(), getOrders()]);
  const p = purchases[0];
  const kgSold = orders.reduce((a, o) => a + o.kg, 0);
  const sales = orders.reduce((a, o) => a + o.amount + o.delivery_charge, 0);
  const del = orders.reduce((a, o) => a + o.delivery_cost, 0);
  // estimate monthly volume from the last 30 days
  const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const kg30 = orders.filter((o) => o.date >= since).reduce((a, o) => a + o.kg, 0);
  return (
    <div>
      <PageHeader title="Price calculator" sub="Pre-filled with your real numbers. Change anything to see what happens." />
      <Calculator d={{
        mandiRate: p?.rate ?? 100, tax: p?.mandi_tax_pct ?? s.default_mandi_tax_pct, transportPerKg: p && p.raw_kg ? p.transport / p.raw_kg : 0,
        wastage: p?.wastage_pct ?? s.default_wastage_pct, packaging: s.packaging_per_kg, labour: s.labour_per_kg,
        delivery: kgSold ? del / kgSold : 0, fixed: s.monthly_fixed_cost, price: kgSold ? sales / kgSold : 220, kgMonth: Math.round(kg30 || kgSold || 100),
      }} />
    </div>
  );
}
