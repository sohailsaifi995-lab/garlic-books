'use client';
import { useState } from 'react';

const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
const inr2 = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);

type D = { mandiRate: number; tax: number; transportPerKg: number; wastage: number; packaging: number; labour: number; delivery: number; fixed: number; price: number; kgMonth: number };

export default function Calculator({ d }: { d: D }) {
  const [v, setV] = useState<Record<keyof D, string>>(Object.fromEntries(Object.entries(d).map(([k, x]) => [k, String(Math.round(x * 100) / 100)])) as any);
  const n = (k: keyof D) => parseFloat(v[k]) || 0;
  const rawPerPeeled = (n('mandiRate') * (1 + n('tax') / 100) + n('transportPerKg')) / Math.max(0.01, 1 - n('wastage') / 100);
  const variable = rawPerPeeled + n('packaging') + n('labour') + n('delivery');
  const margin = n('price') - variable;
  const monthly = margin * n('kgMonth') - n('fixed');
  const breakEven = margin > 0 ? n('fixed') / margin : null;
  const fullCost = variable + (n('kgMonth') > 0 ? n('fixed') / n('kgMonth') : 0);
  const rawNeeded = n('kgMonth') / Math.max(0.01, 1 - n('wastage') / 100);
  const field = (k: keyof D, label: string, hint?: string) => (
    <div><label className="label">{label}</label>
      <input className="input" inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
      {hint && <p className="text-xs text-stone-500 mt-1">{hint}</p>}</div>
  );
  const prices = [140, 160, 180, 200, 220, 240, 260, 280];
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <div className="card p-4 space-y-3">
        <h2 className="font-bold">Your numbers</h2>
        <div className="grid grid-cols-2 gap-3">
          {field('price', 'Selling price (₹/kg)')}
          {field('kgMonth', 'Peeled kg sold / month')}
          {field('mandiRate', 'Mandi rate (₹/kg raw)')}
          {field('tax', 'Mandi tax %')}
          {field('transportPerKg', 'Transport (₹/kg raw)')}
          {field('wastage', 'Wastage %')}
          {field('packaging', 'Packaging (₹/kg)')}
          {field('labour', 'Labour (₹/kg)')}
          {field('delivery', 'Delivery cost (₹/kg)', 'Your actual average')}
          {field('fixed', 'Fixed costs / month (₹)', 'Rent, electricity…')}
        </div>
      </div>
      <div className="space-y-4">
        <div className={`rounded-2xl p-5 text-white ${monthly >= 0 ? 'bg-emerald-700' : 'bg-red-600'}`}>
          <div className="text-sm opacity-90">MONTHLY {monthly >= 0 ? 'PROFIT' : 'LOSS'}</div>
          <div className="text-4xl font-extrabold tabular-nums">{inr(monthly)}</div>
          <div className="text-sm opacity-90">{inr2(margin)} left per kg × {n('kgMonth')} kg − {inr(n('fixed'))} fixed</div>
        </div>
        <div className="card p-4 text-sm space-y-2">
          <div className="flex justify-between"><span>Garlic cost per peeled kg</span><b>{inr2(rawPerPeeled)}</b></div>
          <div className="flex justify-between"><span>Cost per kg before rent (never sell below)</span><b>{inr2(variable)}</b></div>
          <div className="flex justify-between"><span>Full cost per kg incl. rent at this volume</span><b>{inr2(fullCost)}</b></div>
          <div className="flex justify-between"><span>Break-even sales / month</span><b>{breakEven ? `${Math.ceil(breakEven)} kg` : 'Never at this price'}</b></div>
          <div className="flex justify-between"><span>Raw garlic to buy / month</span><b>{Math.ceil(rawNeeded)} kg</b></div>
          <div className="flex justify-between"><span>Price for 20% net margin</span><b>{inr2(fullCost / 0.8)}</b></div>
        </div>
        <div className="card p-4">
          <h3 className="font-bold mb-2">Profit at different prices ({n('kgMonth')} kg/month)</h3>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-stone-500"><th className="py-1">Price/kg</th><th>Per kg</th><th className="text-right">Month</th></tr></thead>
            <tbody>{prices.map((p) => { const m = p - variable, mon = m * n('kgMonth') - n('fixed'); return (
              <tr key={p} className="border-t border-stone-100"><td className="py-1.5">{inr(p)}</td><td className={m < 0 ? 'neg' : 'pos'}>{inr2(m)}</td><td className={`text-right font-semibold ${mon < 0 ? 'neg' : 'pos'}`}>{inr(mon)}</td></tr>); })}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
