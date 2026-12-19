import Link from 'next/link';
import { notFound } from 'next/navigation';
import { enrich, getCosts, getCustomers, getOrder, getOrders } from '@/lib/data';
import { dateLabel, inr, inr2, kg, pct, TYPE_LABEL } from '@/lib/format';
import { Badge, Money, Row, Minus } from "@/components/ui";
import OrderForm from '@/components/OrderForm';
import SubmitButton from '@/components/SubmitButton';
import { deleteOrder, markPaid } from '@/app/actions';

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string; saved?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const row = await getOrder(Number(id));
  if (!row) notFound();
  const costs = await getCosts();
  const o = enrich(row, costs);

  if (sp.edit) {
    const [customers, orders] = await Promise.all([getCustomers(), getOrders()]);
    const kgSum = orders.reduce((a, x) => a + x.kg, 0);
    const dSum = orders.reduce((a, x) => a + x.delivery_cost, 0);
    return (
      <div>
        <h1 className="text-2xl font-bold mb-4">Edit order #{o.id}</h1>
        <OrderForm customers={customers} costPerKg={costs.productCostPerKg} rawPerKg={costs.rawPerPeeledKg} avgDeliveryCostPerKg={kgSum ? dSum / kgSum : 0} init={row} />
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-2xl">
      {sp.saved && <div className="rounded-xl bg-emerald-50 text-emerald-800 px-4 py-2 text-sm font-medium">✓ Saved</div>}
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href="/orders" className="text-sm text-brand-600 font-semibold">← Orders</Link>
          <h1 className="text-2xl font-bold mt-1">{o.customer_name ?? 'Walk-in'}</h1>
          <p className="text-sm text-stone-500">Order #{o.id} · {dateLabel(o.date, true)} · {TYPE_LABEL[o.customer_type ?? 'retail']}</p>
        </div>
        <Link href={`/orders/${o.id}?edit=1`} className="btn-ghost">Edit</Link>
      </div>

      <div className={`rounded-2xl p-5 text-white ${o.profit >= 0 ? 'bg-emerald-700' : 'bg-red-600'}`}>
        <div className="text-sm opacity-90">{o.profit >= 0 ? 'PROFIT' : 'LOSS'} ON THIS ORDER</div>
        <div className="text-4xl font-extrabold tabular-nums">{inr(o.profit)}</div>
        <div className="text-sm opacity-90">Margin {pct(o.margin)} · sold at {inr2(o.pricePerKg)}/kg vs cost {inr2(costs.productCostPerKg)}/kg</div>
      </div>

      <div className="card p-4">
        <h2 className="font-bold mb-1">Breakdown</h2>
        <Row label="Quantity" value={`${kg(o.kg)}${o.grade ? ` · ${o.grade} grade` : ''}`} hint={o.qty_text || undefined} />
        <Row label="Garlic amount" value={inr(o.amount)} />
        <Row label="Delivery charge (customer paid)" value={inr(o.delivery_charge)} />
        <Row label="Total earned" value={inr(o.revenue)} strong />
        <Row label="Raw garlic" hint={`${kg(o.kg)} × ${inr2(costs.rawPerPeeledKg)}`} value={<Minus value={o.rawCost} />} />
        <Row label="Packaging + labour" hint={`${kg(o.kg)} × ${inr2(costs.packagingPerKg + costs.labourPerKg)}`} value={<Minus value={o.packLabourCost} />} />
        <Row label="Delivery cost (you paid)" value={<Minus value={o.delivery_cost} />} />
        {o.other_expense > 0 && <Row label="Other expense" value={<Minus value={o.other_expense} />} />}
        <Row label="Profit / loss" value={<Money value={o.profit} bold />} strong />
      </div>

      <div className="card p-4">
        <h2 className="font-bold mb-1">Payment</h2>
        <Row label="Received" value={inr(o.received)} hint={o.payment_mode.toUpperCase()} />
        <Row label="Due" value={o.due > 0.5 ? <span className="neg font-bold">{inr(o.due)}</span> : <Badge tone="green">Paid</Badge>} />
        {o.due > 0.5 && (
          <form action={markPaid}><input type="hidden" name="id" value={o.id} /><SubmitButton>Mark as fully paid</SubmitButton></form>
        )}
        {o.notes && <p className="text-sm text-stone-500 mt-2">{o.notes}</p>}
      </div>

      <div className="flex gap-2">
        {o.customer_id && <Link href={`/customers/${o.customer_id}`} className="btn-ghost">Customer history</Link>}
        <form action={deleteOrder}><input type="hidden" name="id" value={o.id} /><SubmitButton className="btn-danger" confirm="Delete this order permanently?">Delete</SubmitButton></form>
      </div>
    </div>
  );
}
