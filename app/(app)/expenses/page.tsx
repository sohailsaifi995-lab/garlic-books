import { getExpenses, todayIST } from '@/lib/data';
import { dateLabel, inr } from '@/lib/format';
import { PageHeader } from '@/components/ui';
import SubmitButton from '@/components/SubmitButton';
import { deleteExpense, saveExpense } from '@/app/actions';

const CATS = ['Rent', 'Electricity', 'Salary', 'Phone / Internet', 'Maintenance', 'Marketing', 'Other'];

export default async function Expenses() {
  const list = await getExpenses();
  const byMonth: Record<string, number> = {};
  for (const e of list) byMonth[e.date.slice(0, 7)] = (byMonth[e.date.slice(0, 7)] ?? 0) + e.amount;
  return (
    <div className="space-y-4">
      <PageHeader title="Expenses" sub="Monthly costs not tied to one order: rent, electricity, salaries…" />
      <form action={saveExpense} className="card p-4 grid grid-cols-2 md:grid-cols-5 gap-3">
        <div><label className="label">Date</label><input type="date" name="date" defaultValue={todayIST()} className="input" /></div>
        <div><label className="label">Category</label><select name="category" className="input">{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label className="label">Amount (₹)</label><input name="amount" className="input" inputMode="decimal" required /></div>
        <div><label className="label">Note</label><input name="notes" className="input" /></div>
        <div className="flex items-end"><SubmitButton>Add expense</SubmitButton></div>
        <p className="col-span-2 md:col-span-5 text-xs text-stone-500">Don't add packaging, peeling labour or delivery here. Those are already counted per kg / per order.</p>
      </form>
      <div className="flex gap-2 flex-wrap">
        {Object.entries(byMonth).map(([m, v]) => <div key={m} className="card px-3 py-2 text-sm"><b>{m}</b>: {inr(v)}</div>)}
      </div>
      <div className="card divide-y divide-stone-100">
        {list.map((e) => (
          <div key={e.id} className="flex items-center justify-between p-3">
            <div><div className="font-semibold">{e.category}</div><div className="text-xs text-stone-500">{dateLabel(e.date, true)}{e.notes ? ` · ${e.notes}` : ''}</div></div>
            <div className="text-right"><div className="font-bold">{inr(e.amount)}</div>
              <form action={deleteExpense}><input type="hidden" name="id" value={e.id} /><SubmitButton className="text-xs text-red-600" confirm="Delete this expense?">Delete</SubmitButton></form></div>
          </div>
        ))}
      </div>
    </div>
  );
}
