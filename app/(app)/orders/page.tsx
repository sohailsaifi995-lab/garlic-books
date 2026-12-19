import Link from 'next/link';
import { enrich, getCosts, getOrders, periodRange, PERIODS, type Period } from '@/lib/data';
import { dateLabel, inr, kg, pct } from '@/lib/format';
import { Badge, Empty, Money, PageHeader } from '@/components/ui';

export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const period = (PERIODS.some((x) => x.key === sp.p) ? sp.p : 'all') as Period;
  const costs = await getCosts();
  let orders = (await getOrders(periodRange(period))).map((o) => enrich(o, costs));
  const qtext = (sp.q ?? '').trim().toLowerCase();
  if (qtext) orders = orders.filter((o) => (o.customer_name ?? '').toLowerCase().includes(qtext) || (o.customer_phone ?? '').includes(qtext) || o.notes.toLowerCase().includes(qtext));
  if (sp.type) orders = orders.filter((o) => (o.customer_type ?? 'retail') === sp.type);
  if (sp.result === 'loss') orders = orders.filter((o) => o.profit < 0);
  if (sp.result === 'profit') orders = orders.filter((o) => o.profit >= 0);
  if (sp.result === 'unpaid') orders = orders.filter((o) => o.due > 0.5);

  const t = orders.reduce((a, o) => ({ kg: a.kg + o.kg, rev: a.rev + o.revenue, profit: a.profit + o.profit }), { kg: 0, rev: 0, profit: 0 });

  return (
    <div className="space-y-4">
      <PageHeader title="Orders" sub="Every sale with its own profit or loss" action={<Link href="/orders/new" className="btn-primary">＋ New</Link>} />
      <form className="card p-3 grid grid-cols-2 md:grid-cols-5 gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search name / phone" className="input col-span-2" />
        <select name="p" defaultValue={period} className="input">{PERIODS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select>
        <select name="type" defaultValue={sp.type ?? ''} className="input">
          <option value="">All customers</option><option value="retail">Home customers</option><option value="business">Shops / Restaurants</option><option value="distributor">Distributors</option>
        </select>
        <select name="result" defaultValue={sp.result ?? ''} className="input">
          <option value="">Profit & loss</option><option value="profit">Only profit</option><option value="loss">Only loss</option><option value="unpaid">Unpaid</option>
        </select>
        <button className="btn-ghost col-span-2 md:col-span-5">Apply filters</button>
      </form>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="card p-3"><div className="text-xs text-stone-500">Orders · kg</div><div className="font-bold">{orders.length} · {kg(t.kg)}</div></div>
        <div className="card p-3"><div className="text-xs text-stone-500">Earned</div><div className="font-bold">{inr(t.rev)}</div></div>
        <div className="card p-3"><div className="text-xs text-stone-500">Profit (before rent)</div><div className="font-bold"><Money value={t.profit} /></div></div>
      </div>

      {orders.length === 0 ? <Empty>No orders match.</Empty> : (
        <div className="card divide-y divide-stone-100">
          {orders.map((o) => (
            <Link key={o.id} href={`/orders/${o.id}`} className="flex items-center justify-between gap-3 p-3 hover:bg-stone-50">
              <div className="min-w-0">
                <div className="font-semibold truncate">{o.customer_name ?? 'Walk-in'} {o.due > 0.5 && <Badge tone="amber">Due {inr(o.due)}</Badge>}</div>
                <div className="text-xs text-stone-500">{dateLabel(o.date)} · {kg(o.kg)} @ {inr(o.pricePerKg)}/kg · {inr(o.revenue)}</div>
              </div>
              <div className="text-right shrink-0">
                <Money value={o.profit} bold />
                <div className="text-xs text-stone-500">{pct(o.margin)}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
      <p className="text-xs text-stone-500">Profit here = earned − garlic, packing, labour, delivery & order expenses. Rent and other monthly expenses are taken off on the Dashboard.</p>
    </div>
  );
}
