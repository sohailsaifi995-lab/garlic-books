import { getCosts, getOrders, getPurchases, getSettings, purchasePeeled, purchaseTotal, todayIST } from '@/lib/data';
import { dateLabel, inr, inr2, kg } from '@/lib/format';
import { PageHeader, Row, Stat } from '@/components/ui';
import SubmitButton from '@/components/SubmitButton';
import { deletePurchase, savePurchase } from '@/app/actions';

export default async function Stock() {
  const [settings, purchases, orders] = await Promise.all([getSettings(), getPurchases(), getOrders()]);
  const costs = await getCosts(settings, purchases);
  const sold = orders.reduce((a, o) => a + o.kg, 0);
  const stock = costs.producedPeeledKg - sold;
  return (
    <div className="space-y-4">
      <PageHeader title="Stock & mandi purchases" sub="Every raw garlic purchase. Your garlic cost per kg is the average of all of them." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Raw garlic bought" value={kg(costs.purchasedRawKg)} hint={inr(costs.purchaseTotal)} />
        <Stat label="Peeled produced" value={kg(costs.producedPeeledKg)} hint="After wastage" />
        <Stat label="Sold" value={kg(sold)} />
        <Stat label="Stock in hand" value={kg(stock)} tone={stock < 0 ? 'neg' : undefined} hint={stock < 0 ? 'Add missing purchases' : `Worth ${inr(stock * costs.rawPerPeeledKg)}`} />
      </div>
      <div className="card p-4">
        <Row label="Garlic cost per peeled kg" hint="Mandi + tax + transport, after wastage" value={<b>{inr2(costs.rawPerPeeledKg)}</b>} />
        <Row label="+ Packaging + labour per kg" value={inr2(costs.packagingPerKg + costs.labourPerKg)} />
        <Row label="Product cost per kg" value={inr2(costs.productCostPerKg)} strong />
      </div>

      <details className="card p-4" open={purchases.length === 0}>
        <summary className="font-bold cursor-pointer">＋ Add mandi purchase</summary>
        <form action={savePurchase} className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
          <div><label className="label">Date</label><input type="date" name="date" defaultValue={todayIST()} className="input" /></div>
          <div><label className="label">Supplier</label><input name="supplier" defaultValue="Mandi" className="input" /></div>
          <div><label className="label">Raw garlic (kg)</label><input name="raw_kg" className="input" inputMode="decimal" required /></div>
          <div><label className="label">Rate (₹/kg)</label><input name="rate" defaultValue={costs.lastMandiRate || ''} className="input" inputMode="decimal" required /></div>
          <div><label className="label">Mandi tax %</label><input name="mandi_tax_pct" defaultValue={settings.default_mandi_tax_pct} className="input" inputMode="decimal" /></div>
          <div><label className="label">Transport (₹ total)</label><input name="transport" className="input" inputMode="decimal" placeholder="0" /></div>
          <div><label className="label">Other cost (₹)</label><input name="other_cost" className="input" inputMode="decimal" placeholder="0" /></div>
          <div><label className="label">Wastage %</label><input name="wastage_pct" defaultValue={settings.default_wastage_pct} className="input" inputMode="decimal" /></div>
          <div className="col-span-2 md:col-span-3"><label className="label">Notes</label><input name="notes" className="input" /></div>
          <div className="flex items-end"><SubmitButton>Save purchase</SubmitButton></div>
        </form>
      </details>

      <div className="card divide-y divide-stone-100">
        {purchases.map((p) => {
          const total = purchaseTotal(p), peeled = purchasePeeled(p);
          return (
            <div key={p.id} className="flex items-center justify-between gap-3 p-3">
              <div>
                <div className="font-semibold">{dateLabel(p.date, true)} · {kg(p.raw_kg)} @ {inr(p.rate)}</div>
                <div className="text-xs text-stone-500">{p.supplier} · tax {p.mandi_tax_pct}% · transport {inr(p.transport)} · wastage {p.wastage_pct}% → {kg(peeled)} peeled{p.notes ? ` · ${p.notes}` : ''}</div>
              </div>
              <div className="text-right">
                <div className="font-bold">{inr(total)}</div>
                <div className="text-xs text-stone-500">{inr2(peeled ? total / peeled : 0)}/peeled kg</div>
                <form action={deletePurchase}><input type="hidden" name="id" value={p.id} /><SubmitButton className="text-xs text-red-600" confirm="Delete this purchase?">Delete</SubmitButton></form>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
