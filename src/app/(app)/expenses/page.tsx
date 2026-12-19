import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { addMonths, endOfMonth, isDate, monthLabel, shortDate, startOfMonth, todayIST } from "@/lib/dates";
import { inr } from "@/lib/format";
import { ensureRecurringExpenses, expensesBetween, profitBetween } from "@/lib/queries";
import { ActionForm, QuickAction, SubmitButton } from "@/components/action-form";
import { Empty, PageHeader, Stat, btnSmall } from "@/components/ui";
import { addExpense, deleteExpense, stopRecurring } from "../actions";

const CATS = ["Rent", "Electricity", "Labour salary", "Petrol", "Repair", "Phone", "Packing material", "Other"];

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireOwner();
  await ensureRecurringExpenses();
  const sp = await searchParams;
  const today = todayIST();
  const month = isDate(sp.m) ? startOfMonth(sp.m) : startOfMonth(today);
  const list = await expensesBetween(month, endOfMonth(month));
  const total = list.reduce((a, e) => a + e.amount, 0);
  const pnl = await profitBetween(month, endOfMonth(month));
  const prev = (await expensesBetween(addMonths(month, -1), endOfMonth(addMonths(month, -1)))).reduce((a, e) => a + e.amount, 0);
  const repeating = list.filter((e) => e.recurring || e.recurringSourceId).reduce((a, e) => a + e.amount, 0);

  return (
    <div>
      <PageHeader
        title="Expenses"
        sub="Rent, electricity, salaries and other costs that are not per kg"
        right={
          <div className="flex items-center gap-2 font-semibold">
            <Link href={`/expenses?m=${addMonths(month, -1)}`} className={btnSmall} aria-label="Previous month">‹</Link>
            {monthLabel(month)}
            <Link href={`/expenses?m=${addMonths(month, 1)}`} className={btnSmall} aria-label="Next month">›</Link>
          </div>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        <Stat label="Rent, bills & other costs" value={inr(total)} sub={prev ? `Last month ${inr(prev)}` : " "} />
        <Stat label="Adds to every kg sold" value={pnl.kg ? inr(total / pnl.kg, 2) : "—"} sub={`${Math.round(pnl.kg)} kg this month · sell more, this drops`} />
        <div className="col-span-2 lg:col-span-1">
          <Stat label="Repeats every month" value={inr(repeating)} sub="Added by itself each month" />
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="card !px-0 !pb-1 lg:col-span-2">
          <h2 className="mb-2 px-[18px] text-[17px] font-bold">{monthLabel(month)}</h2>
          {list.length === 0 ? (
            <div className="px-[18px] pb-4"><Empty>No expenses this month yet.</Empty></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl min-w-[520px]">
                <thead><tr><th>Date</th><th>What for</th><th>Note</th><th>Repeats</th><th className="r">Amount</th><th /></tr></thead>
                <tbody>
                  {list.map((e) => (
                    <tr key={e.id}>
                      <td>{shortDate(e.date)}</td>
                      <td className="font-bold">{e.category}</td>
                      <td>{e.note}</td>
                      <td>
                        {e.recurring ? (
                          <span className="flex items-center gap-2">Monthly <QuickAction action={stopRecurring} hidden={{ id: e.id }} confirm="Stop adding this every month?" className="text-[12px] text-muted underline">stop</QuickAction></span>
                        ) : e.recurringSourceId ? "Monthly" : "—"}
                      </td>
                      <td className="r font-semibold">{inr(e.amount)}</td>
                      <td className="r"><QuickAction action={deleteExpense} hidden={{ id: e.id }} confirm="Delete this expense?" className="text-[13px] text-muted underline">Delete</QuickAction></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td className="font-bold">Total</td><td><br /></td><td><br /></td><td><br /></td><td className="r font-extrabold">{inr(total)}</td><td><br /></td></tr></tfoot>
              </table>
            </div>
          )}
          <p className="px-[18px] py-3 text-[13px] text-muted">Labour paid per kg and packing are already counted in each order, so don&apos;t add them here.</p>
        </div>
        <div className="card">
          <h2 className="mb-3 text-[17px] font-bold">Add an expense</h2>
          <ActionForm action={addExpense} className="flex flex-col gap-3">
            <div>
              <label htmlFor="category" className="mb-1.5 block text-[13px] font-medium text-muted">What for</label>
              <select id="category" name="category" className="inp">{CATS.map((c) => <option key={c}>{c}</option>)}</select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="amount" className="mb-1.5 block text-[13px] font-medium text-muted">Amount (₹)</label>
                <input id="amount" name="amount" type="number" min="1" step="1" inputMode="decimal" className="inp" required />
              </div>
              <div>
                <label htmlFor="date" className="mb-1.5 block text-[13px] font-medium text-muted">Date</label>
                <input id="date" name="date" type="date" className="inp" defaultValue={month === startOfMonth(today) ? today : month} />
              </div>
            </div>
            <input name="note" aria-label="Note" placeholder="Note (optional)" className="inp" />
            <label className="flex min-h-11 items-center justify-between text-[15px]">
              Repeats every month
              <input type="checkbox" name="recurring" className="h-6 w-6 accent-brand" />
            </label>
            <SubmitButton>Save expense</SubmitButton>
          </ActionForm>
        </div>
      </div>
    </div>
  );
}
