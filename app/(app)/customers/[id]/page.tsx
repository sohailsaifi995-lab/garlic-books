import Link from 'next/link';
import { notFound } from 'next/navigation';
import { enrich, getCosts, getOrders } from '@/lib/data';
import { q } from '@/lib/db';
import { dateLabel, inr, kg, pct } from '@/lib/format';
import { Badge, Money, Stat } from '@/components/ui';
import SubmitButton from '@/components/SubmitButton';
import { deleteCustomer, updateCustomer } from '@/app/actions';

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [c] = await q<any>('select * from customers where id=$1', [Number(id)]);
  if (!c) notFound();
  const costs = await getCosts();
  const orders = (await getOrders({ customerId: c.id })).map((o) => enrich(o, costs));
  const t = orders.reduce((a, o) => ({ kg: a.kg + o.kg, rev: a.rev + o.revenue, profit: a.profit + o.profit, due: a.due + Math.max(o.due, 0) }), { kg: 0, rev: 0, profit: 0, due: 0 });
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href="/customers" className="text-sm text-brand-600 font-semibold">← Parties</Link>
          <h1 className="text-2xl font-bold mt-1">{c.name}</h1>
          <p className="text-sm text-stone-500">{[c.phone, c.phone2].filter(Boolean).join(' / ') || 'No phone'}{c.address ? ` · ${c.address}` : ''}</p>
        </div>
        <div className="flex gap-2">
          {c.phone && <a href={`https://wa.me/91${c.phone.replace(/\D/g, '').slice(-10)}`} target="_blank" className="btn-ghost">WhatsApp</a>}
          <Link href={`/orders/new?customer=${c.id}`} className="btn-primary">＋ Sale</Link>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Orders" value={orders.length} hint={kg(t.kg)} />
        <Stat label="Total earned" value={inr(t.rev)} hint={t.kg ? `avg ${inr(t.rev / t.kg)}/kg` : undefined} />
        <Stat label="Profit (before rent)" value={<Money value={t.profit} />} hint={t.rev ? pct(t.profit / t.rev) : undefined} />
        <Stat label="Due" value={inr(t.due)} tone={t.due > 0.5 ? 'neg' : undefined} />
      </div>
      <div className="card divide-y divide-stone-100">
        <h2 className="font-bold p-3">Order history</h2>
        {orders.map((o) => (
          <Link key={o.id} href={`/orders/${o.id}`} className="flex justify-between gap-3 p-3 hover:bg-stone-50">
            <div>
              <div className="font-medium">{dateLabel(o.date, true)} · {kg(o.kg)}</div>
              <div className="text-xs text-stone-500">{inr(o.amount)}{o.delivery_charge ? ` + ${inr(o.delivery_charge)} delivery` : ''} · {inr(o.pricePerKg)}/kg</div>
            </div>
            <div className="text-right"><Money value={o.profit} bold /><div>{o.due > 0.5 ? <Badge tone="amber">Due {inr(o.due)}</Badge> : <Badge tone="green">Paid</Badge>}</div></div>
          </Link>
        ))}
      </div>
      <details className="card p-4">
        <summary className="font-bold cursor-pointer">Edit customer</summary>
        <form action={updateCustomer} className="grid sm:grid-cols-2 gap-3 mt-3">
          <input type="hidden" name="id" value={c.id} />
          <div><label className="label">Name</label><input name="name" defaultValue={c.name} className="input" required /></div>
          <div><label className="label">Type</label>
            <select name="type" defaultValue={c.type} className="input"><option value="retail">Home customer</option><option value="business">Shop / Restaurant</option><option value="distributor">Distributor</option></select></div>
          <div><label className="label">Phone</label><input name="phone" defaultValue={c.phone} className="input" /></div>
          <div><label className="label">Phone 2</label><input name="phone2" defaultValue={c.phone2} className="input" /></div>
          <div className="sm:col-span-2"><label className="label">Address</label><input name="address" defaultValue={c.address} className="input" /></div>
          <div className="sm:col-span-2"><SubmitButton>Save customer</SubmitButton></div>
        </form>
        <form action={deleteCustomer} className="mt-3"><input type="hidden" name="id" value={c.id} />
          <SubmitButton className="btn-danger" confirm="Delete this customer? Their orders stay, but without a name.">Delete customer</SubmitButton></form>
      </details>
    </div>
  );
}
