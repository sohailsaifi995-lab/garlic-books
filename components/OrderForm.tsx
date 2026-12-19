'use client';
import { useMemo, useState } from 'react';
import { saveOrder } from '@/app/actions';
import SubmitButton from './SubmitButton';
import type { Customer } from '@/lib/data';

type Init = {
  id?: number; date: string; customer_id?: number | null; customer_name?: string | null; kg?: number; qty_text?: string; grade?: string;
  amount?: number; delivery_charge?: number; delivery_cost?: number; other_expense?: number; received?: number; payment_mode?: string; notes?: string;
};
const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

export default function OrderForm({ customers, costPerKg, rawPerKg, avgDeliveryCostPerKg, init }: {
  customers: Customer[]; costPerKg: number; rawPerKg: number; avgDeliveryCostPerKg: number; init: Init;
}) {
  const [name, setName] = useState(init.customer_name ?? '');
  const [kgv, setKg] = useState(init.kg ? String(init.kg) : '');
  const [rate, setRate] = useState(init.kg && init.amount != null ? String(Math.round((init.amount / init.kg) * 100) / 100) : '');
  const [amount, setAmount] = useState(init.amount != null ? String(init.amount) : '');
  const [dc, setDc] = useState(init.delivery_charge ? String(init.delivery_charge) : '');
  const [dcost, setDcost] = useState(init.delivery_cost ? String(init.delivery_cost) : '');
  const [other, setOther] = useState(init.other_expense ? String(init.other_expense) : '');
  const [paid, setPaid] = useState(init.id ? (init.received ?? 0) >= (init.amount ?? 0) + (init.delivery_charge ?? 0) - 0.5 : true);
  const [received, setReceived] = useState(init.received != null ? String(init.received) : '');

  const match = useMemo(() => customers.find((c) => c.name.toLowerCase() === name.trim().toLowerCase()), [customers, name]);
  const n = (v: string) => parseFloat(v) || 0;
  const revenue = n(amount) + n(dc);
  const goods = n(kgv) * costPerKg;
  const profit = revenue - goods - n(dcost) - n(other);
  const minPrice = n(kgv) > 0 ? (goods + n(dcost) + n(other) - n(dc)) / n(kgv) : costPerKg;

  const onKg = (v: string) => { setKg(v); if (rate) setAmount(String(Math.round(n(v) * n(rate)))); };
  const onRate = (v: string) => { setRate(v); if (kgv) setAmount(String(Math.round(n(kgv) * n(v)))); };
  const onAmount = (v: string) => { setAmount(v); if (n(kgv) > 0) setRate(String(Math.round((n(v) / n(kgv)) * 100) / 100)); };

  return (
    <form action={saveOrder} className="space-y-4">
      {init.id && <input type="hidden" name="id" value={init.id} />}
      <input type="hidden" name="customer_id" value={match?.id ?? ''} />
      <input type="hidden" name="received" value={paid ? '' : received || '0'} />

      <div className="card p-4 space-y-3">
        <h2 className="font-bold">Customer</h2>
        <div>
          <label className="label">Name</label>
          <input name="customer_name" list="customers" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Type or pick a customer" autoComplete="off" />
          <datalist id="customers">{customers.map((c) => <option key={c.id} value={c.name}>{c.phone}</option>)}</datalist>
          {match ? <p className="text-xs text-emerald-700 mt-1">✓ Existing customer {match.phone && `· ${match.phone}`}</p>
            : name.trim() && <p className="text-xs text-stone-500 mt-1">New customer will be created</p>}
        </div>
        {!match && name.trim() && (
          <div className="grid sm:grid-cols-3 gap-3">
            <div><label className="label">Phone</label><input name="customer_phone" className="input" inputMode="tel" /></div>
            <div><label className="label">Type</label>
              <select name="customer_type" className="input" defaultValue="retail">
                <option value="retail">Home customer</option><option value="business">Shop / Restaurant</option><option value="distributor">Distributor</option>
              </select></div>
            <div className="sm:col-span-1"><label className="label">Address</label><input name="customer_address" className="input" /></div>
          </div>
        )}
      </div>

      <div className="card p-4 space-y-3">
        <h2 className="font-bold">Order</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div><label className="label">Date</label><input type="date" name="date" defaultValue={init.date} className="input" required /></div>
          <div><label className="label">Quantity (kg)</label><input name="kg" value={kgv} onChange={(e) => onKg(e.target.value)} className="input" inputMode="decimal" required placeholder="e.g. 1.5" /></div>
          <div><label className="label">Rate (₹/kg)</label><input value={rate} onChange={(e) => onRate(e.target.value)} className="input" inputMode="decimal" placeholder="e.g. 220" /></div>
          <div><label className="label">Amount (₹)</label><input name="amount" value={amount} onChange={(e) => onAmount(e.target.value)} className="input" inputMode="decimal" required /></div>
          <div><label className="label">Grade</label>
            <select name="grade" defaultValue={init.grade ?? ''} className="input"><option value="">—</option><option value="A">A grade</option><option value="B">B grade</option><option value="Mixed">Mixed</option></select></div>
          <div className="col-span-2 sm:col-span-3"><label className="label">Quantity note (optional)</label><input name="qty_text" defaultValue={init.qty_text ?? ''} className="input" placeholder="e.g. 1 kg A + 1 kg B" /></div>
        </div>
      </div>

      <div className="card p-4 space-y-3">
        <h2 className="font-bold">Delivery & costs</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div><label className="label">Delivery charge (customer paid)</label><input name="delivery_charge" value={dc} onChange={(e) => setDc(e.target.value)} className="input" inputMode="decimal" placeholder="0" /></div>
          <div><label className="label">Delivery cost (you paid)</label><input name="delivery_cost" value={dcost} onChange={(e) => setDcost(e.target.value)} className="input" inputMode="decimal" placeholder="0" />
            <p className="text-xs text-stone-500 mt-1">Your average so far: {inr(avgDeliveryCostPerKg)}/kg</p></div>
          <div><label className="label">Other expense on this order</label><input name="other_expense" value={other} onChange={(e) => setOther(e.target.value)} className="input" inputMode="decimal" placeholder="0" /></div>
        </div>
      </div>

      <div className="card p-4 space-y-3">
        <h2 className="font-bold">Payment</h2>
        <div className="flex gap-2">
          <button type="button" onClick={() => setPaid(true)} className={paid ? 'btn-primary' : 'btn-ghost'}>Fully paid</button>
          <button type="button" onClick={() => setPaid(false)} className={!paid ? 'btn-primary' : 'btn-ghost'}>Unpaid / part paid</button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {!paid && <div><label className="label">Amount received (₹)</label><input value={received} onChange={(e) => setReceived(e.target.value)} className="input" inputMode="decimal" placeholder="0" /></div>}
          <div><label className="label">Mode</label>
            <select name="payment_mode" defaultValue={init.payment_mode ?? 'cash'} className="input"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank</option><option value="credit">Credit</option></select></div>
        </div>
        <div><label className="label">Notes</label><input name="notes" defaultValue={init.notes ?? ''} className="input" /></div>
      </div>

      {/* Live profit */}
      <div className={`rounded-2xl p-4 text-white sticky bottom-20 md:bottom-4 shadow-lg ${profit >= 0 ? 'bg-emerald-700' : 'bg-red-600'}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs opacity-90">{profit >= 0 ? 'PROFIT ON THIS ORDER' : 'LOSS ON THIS ORDER'}</div>
            <div className="text-3xl font-extrabold tabular-nums">{inr(profit)}</div>
            <div className="text-xs opacity-90">Earn {inr(revenue)} − garlic {inr(n(kgv) * rawPerKg)} − pack/labour {inr(goods - n(kgv) * rawPerKg)} − delivery {inr(n(dcost) + n(other))}</div>
            {n(kgv) > 0 && <div className="text-xs opacity-90 mt-0.5">Lowest price without loss: {inr(minPrice)}/kg</div>}
          </div>
          <SubmitButton className="btn bg-white text-stone-900 hover:bg-stone-100">{init.id ? 'Save' : 'Save sale'}</SubmitButton>
        </div>
      </div>
    </form>
  );
}
