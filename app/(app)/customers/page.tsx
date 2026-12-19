import Link from 'next/link';
import { getCustomerStats } from '@/lib/data';
import { dateLabel, inr, kg, TYPE_LABEL } from '@/lib/format';
import { Badge, Money, PageHeader } from '@/components/ui';

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string }> }) {
  const sp = await searchParams;
  let list = await getCustomerStats();
  const qt = (sp.q ?? '').toLowerCase().trim();
  if (qt) list = list.filter((c) => c.name.toLowerCase().includes(qt) || c.phone.includes(qt));
  const sort = sp.sort ?? 'revenue';
  list.sort((a, b) => sort === 'profit' ? a.profit - b.profit : sort === 'due' ? b.due - a.due : sort === 'recent' ? (b.lastOrder ?? '').localeCompare(a.lastOrder ?? '') : b.revenue - a.revenue);
  const totalDue = list.reduce((a, c) => a + c.due, 0);
  return (
    <div className="space-y-4">
      <PageHeader title="Parties" sub={`${list.length} customers · ${inr(totalDue)} to collect`} />
      <form className="card p-3 grid grid-cols-3 gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search name / phone" className="input col-span-2" />
        <select name="sort" defaultValue={sort} className="input">
          <option value="revenue">Top buyers</option><option value="profit">Biggest loss first</option><option value="due">Most due</option><option value="recent">Recent</option>
        </select>
        <button className="btn-ghost col-span-3">Apply</button>
      </form>
      <div className="card divide-y divide-stone-100">
        {list.map((c) => (
          <Link key={c.id} href={`/customers/${c.id}`} className="flex items-center justify-between gap-3 p-3 hover:bg-stone-50">
            <div className="min-w-0">
              <div className="font-semibold truncate">{c.name} {c.type !== 'retail' && <Badge tone="blue">{TYPE_LABEL[c.type]}</Badge>}</div>
              <div className="text-xs text-stone-500">{c.phone || 'No phone'} · {c.orders} orders · {kg(c.kg)}{c.lastOrder ? ` · last ${dateLabel(c.lastOrder)}` : ''}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-semibold">{inr(c.revenue)}</div>
              <div className="text-xs"><Money value={c.profit} /> {c.due > 0.5 && <Badge tone="amber">Due {inr(c.due)}</Badge>}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
