import Link from 'next/link';
import { getSummary, type Period, PERIODS } from '@/lib/data';
import { inr, inr2, kg, pct, dateLabel, TYPE_LABEL } from '@/lib/format';
import { Money, PeriodTabs, Row, Stat, Badge, Minus } from "@/components/ui";
import DailyChart from '@/components/DailyChart';

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const sp = await searchParams;
  const period = (PERIODS.some((x) => x.key === sp.p) ? sp.p : 'all') as Period;
  const s = await getSummary(period);
  const profit = s.netProfit >= 0;

  if (s.orderCount === 0 && s.costs.purchasedRawKg === 0 && period === 'all') {
    return (
      <div className="card p-8 text-center space-y-3 mt-10">
        <h1 className="text-2xl font-bold">Welcome to Garlic Books</h1>
        <p className="text-stone-600">No data yet. Import your Google Sheet data once, or start by adding a mandi purchase and a sale.</p>
        <div className="flex gap-2 justify-center flex-wrap">
          <Link href="/settings#import" className="btn-primary">Import my data</Link>
          <Link href="/stock" className="btn-ghost">Add purchase</Link>
          <Link href="/orders/new" className="btn-ghost">Add sale</Link>
        </div>
      </div>
    );
  }

  const insights: { tone: 'red' | 'green' | 'amber'; text: React.ReactNode }[] = [];
  if (s.marginPerKg < 0)
    insights.push({ tone: 'red', text: <>You lose <b>{inr2(-s.marginPerKg)}</b> on every kg <i>before</i> rent. You earn {inr2(s.avgRevenuePerKg)}/kg, but each kg costs {inr2(s.variableCostPerKg)}. Raise prices or cut raw garlic cost.</> });
  else if (s.breakEvenKgPerMonth)
    insights.push({ tone: s.netProfit >= 0 ? 'green' : 'amber', text: <>Each kg leaves you <b>{inr2(s.marginPerKg)}</b> after its costs. Sell <b>{kg(s.breakEvenKgPerMonth)}</b> a month to cover your fixed costs of {inr(s.settings.monthly_fixed_cost)}.</> });
  for (const [t, v] of Object.entries(s.byType))
    if (v.profit < 0) insights.push({ tone: 'red', text: <><b>{TYPE_LABEL[t] ?? t}</b> orders lost {inr(-v.profit)} on {kg(v.kg)} (avg {inr(v.revenue / v.kg)}/kg vs cost {inr(s.costs.productCostPerKg)}/kg).</> });
  if (s.pending > 0.5) insights.push({ tone: 'amber', text: <><b>{inr(s.pending)}</b> is still to be collected from customers.</> });
  if (s.stockKg < 0) insights.push({ tone: 'amber', text: <>You've sold {kg(-s.stockKg)} more than your purchases produce. Add your latest mandi purchases in Stock.</> });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <Link href="/orders/new" className="btn-primary hidden md:inline-flex">＋ New sale</Link>
      </div>
      <PeriodTabs current={period} />

      {/* Big status */}
      <div className={`rounded-2xl p-5 text-white ${profit ? 'bg-emerald-700' : 'bg-red-600'}`}>
        <div className="text-sm font-medium opacity-90">{profit ? 'YOU ARE IN PROFIT' : 'YOU ARE IN LOSS'} · {PERIODS.find((p) => p.key === period)?.label}</div>
        <div className="text-4xl font-extrabold mt-1 tabular-nums">{inr(s.netProfit)}</div>
        <div className="text-sm opacity-90 mt-1">
          {s.orderCount} orders · {kg(s.kg)} sold · margin {pct(s.revenue ? s.netProfit / s.revenue : 0)}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Money earned" value={inr(s.revenue)} hint={`Sales ${inr(s.sales)} + delivery ${inr(s.deliveryCharges)}`} />
        <Stat label="Profit on goods" value={<Money value={s.grossProfit} />} hint="After garlic, packing & labour" />
        <Stat label="Stock in hand" value={kg(Math.max(s.stockKg, 0))} hint={`Worth ${inr(s.stockValue)} at cost`} />
        <Stat label="To collect" value={inr(s.pending)} hint="Unpaid by customers" tone={s.pending > 0.5 ? 'neg' : undefined} />
      </div>

      {insights.length > 0 && (
        <div className="card p-4 space-y-2">
          <h2 className="font-bold">What the numbers say</h2>
          {insights.map((i, k) => (
            <div key={k} className={`rounded-xl px-3 py-2 text-sm ${i.tone === 'red' ? 'bg-red-50 text-red-900' : i.tone === 'green' ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>{i.text}</div>
          ))}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-4">
          <h2 className="font-bold mb-1">Profit & Loss</h2>
          <Row label="Garlic sales" value={inr(s.sales)} />
          <Row label="Delivery charges collected" value={inr(s.deliveryCharges)} />
          <Row label="Total money earned" value={inr(s.revenue)} strong />
          <Row label="Raw garlic used" hint={`${inr2(s.costs.rawPerPeeledKg)} per peeled kg (incl. tax, transport, wastage)`} value={<Minus value={s.rawCost} />} />
          <Row label="Packaging" value={<Minus value={s.packagingCost} />} />
          <Row label="Peeling labour" value={<Minus value={s.labourCost} />} />
          <Row label="Profit on goods" value={<Money value={s.grossProfit} />} strong />
          <Row label="Delivery cost (paid by you)" hint={`${inr2(s.deliveryCostPerKg)} per kg`} value={<Minus value={s.deliveryCost} />} />
          {s.otherOrderExp > 0 && <Row label="Other order expenses" value={<Minus value={s.otherOrderExp} />} />}
          {Object.entries(s.expenseByCat).map(([c, v]) => <Row key={c} label={c} value={<Minus value={v} />} />)}
          <Row label="NET PROFIT / LOSS" value={<Money value={s.netProfit} bold />} strong />
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="font-bold mb-1">Per kg</h2>
            <Row label="You earn per kg" hint="Average incl. delivery charge" value={inr2(s.avgRevenuePerKg)} />
            <Row label="It costs you per kg" hint="Garlic + packing + labour + delivery" value={inr2(s.variableCostPerKg)} />
            <Row label="Left per kg (before rent etc.)" value={<Money value={s.marginPerKg} bold />} strong />
            <Row label="Break-even sales per month" value={s.breakEvenKgPerMonth ? kg(s.breakEvenKgPerMonth) : <span className="neg">Not possible at this price</span>} />
            <Link href="/calculator" className="text-sm text-brand-600 font-semibold">Try different prices →</Link>
          </div>
          <div className="card p-4">
            <h2 className="font-bold mb-1">Cash (as of today)</h2>
            <Row label="Cash received from customers" value={inr(s.cashIn)} />
            <Row label="Cash spent (garlic, packing, labour, delivery, expenses)" value={<Minus value={s.cashOut} />} />
            <Row label="Net cash" value={<Money value={s.netCash} bold />} strong />
            <p className="text-xs text-stone-500">Plus {inr(s.stockValue)} locked in {kg(Math.max(s.stockKg, 0))} of unsold stock.</p>
          </div>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-bold">Last 30 days</h2>
          <div className="flex gap-3 text-xs text-stone-500">
            <span className="flex items-center gap-1"><i className="w-3 h-3 rounded bg-[#a7d3b7] inline-block" />Sales</span>
            <span className="flex items-center gap-1"><i className="w-3 h-3 rounded bg-brand-600 inline-block" />Profit</span>
            <span className="flex items-center gap-1"><i className="w-3 h-3 rounded bg-red-600 inline-block" />Loss</span>
          </div>
        </div>
        <DailyChart data={s.daily} />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-4">
          <h2 className="font-bold mb-2">By customer type</h2>
          {Object.entries(s.byType).map(([t, v]) => (
            <Row key={t} label={TYPE_LABEL[t] ?? t} hint={`${v.orders} orders · ${kg(v.kg)} · avg ${inr(v.revenue / (v.kg || 1))}/kg`} value={<Money value={v.profit} bold />} />
          ))}
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-bold">Recent orders</h2>
            <Link href="/orders" className="text-sm text-brand-600 font-semibold">All →</Link>
          </div>
          {s.recent.map((o) => (
            <Link key={o.id} href={`/orders/${o.id}`} className="flex justify-between py-2 border-b last:border-0 border-stone-100">
              <div>
                <div className="font-medium">{o.customer_name ?? 'Walk-in'}</div>
                <div className="text-xs text-stone-500">{dateLabel(o.date)} · {kg(o.kg)} · {inr(o.revenue)}</div>
              </div>
              <div className="text-right">
                <Money value={o.profit} bold />
                <div>{o.profit < 0 ? <Badge tone="red">Loss</Badge> : <Badge tone="green">Profit</Badge>}</div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
