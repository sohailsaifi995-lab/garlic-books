import Link from "next/link";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { customers, payments } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { endOfMonth, shortDate, startOfMonth, todayIST } from "@/lib/dates";
import { inr, prettyPhone, waLink } from "@/lib/format";
import { duesList, supplierDues } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { ActionForm, QuickAction, SubmitButton } from "@/components/action-form";
import { Empty, PageHeader, Stat, btnSmall, btnWhatsApp } from "@/components/ui";
import { deletePayment, markPurchasePaid, recordPayment } from "../actions";

export default async function DuesPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const s = await getSettings();
  const today = todayIST();
  const dues = await duesList();
  const suppliers = await supplierDues();
  const db = await getDb();
  const allCustomers = await db.select({ id: customers.id, name: customers.name }).from(customers).orderBy(asc(customers.name));
  const [collected] = await db
    .select({ sum: sql<number>`coalesce(sum(${payments.amount}),0)`, n: sql<number>`count(*)` })
    .from(payments)
    .where(and(gte(payments.date, startOfMonth(today)), lte(payments.date, endOfMonth(today))));
  const recent = await db
    .select({ p: payments, name: customers.name })
    .from(payments)
    .innerJoin(customers, eq(payments.customerId, customers.id))
    .orderBy(desc(payments.date), desc(payments.id))
    .limit(10);

  const total = dues.reduce((a, d) => a + d.owes, 0);
  const late = dues.filter((d) => d.waitingDays > 30);
  const lateTotal = late.reduce((a, d) => a + d.owes, 0);
  const youOwe = suppliers.reduce((a, p) => a + (p.total - p.amountPaid), 0);
  const selected = Number(sp.c) || dues[0]?.customer.id || 0;

  const reminder = (d: (typeof dues)[number]) => {
    const kgs = d.open.map((o) => `${o.order.kg} kg on ${shortDate(o.order.date)}`).join(", ");
    return `Namaste ${d.customer.name.split(" ")[0]} ji, your payment of ${inr(d.owes)} for peeled garlic (${kgs}) is pending.${
      s.upiId ? ` UPI: ${s.upiId}.` : ""
    } Thank you, ${s.businessName}`;
  };

  const forOrders = (d: (typeof dues)[number]) =>
    d.open.length === 0 ? "" : d.open.length === 1 ? `${shortDate(d.open[0].order.date)}, ${d.open[0].order.kg} kg` : `${d.open.length} orders since ${shortDate(d.open[0].order.date)}`;

  return (
    <div>
      <PageHeader title="Money to collect" sub='Orders on "Pay later" or "Part paid" land here by themselves.' />
      <div className="figures">
        <Stat label="Customers owe you" value={inr(total)} sub={`From ${dues.length} customer${dues.length === 1 ? "" : "s"}`} />
        <Stat label="Late (over 30 days)" value={inr(lateTotal)} valueClass={lateTotal > 0 ? "text-loss" : ""} sub={late.map((d) => d.customer.name).join(", ") || "None"} />
        <Stat label="Old dues collected this month" value={inr(Number(collected.sum))} sub={`${Number(collected.n)} payments`} />
        <Stat label="You owe (mandi / suppliers)" value={inr(youOwe)} sub={`${suppliers.length} purchase${suppliers.length === 1 ? "" : "s"} not fully paid`} />
      </div>

      <div className="grid items-start gap-4 lg:gap-5 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5 lg:col-span-2">
          <div className="card">
            <h2 className="mb-2 text-[19px] font-bold leading-snug">Who owes you</h2>
            {dues.length === 0 ? (
              <div className="pb-4"><Empty>Nobody owes you money right now.</Empty></div>
            ) : (
              <>
              {/* Phone */}
              <ul className="sm:hidden">
                {dues.map((d) => (
                  <li key={d.customer.id} className="border-b border-line-soft py-3.5">
                    <div className="flex justify-between gap-3">
                      <Link href={`/customers/${d.customer.id}`} className="font-bold">{d.customer.name}</Link>
                      <b className={d.waitingDays > 30 ? "text-loss" : ""}>{inr(d.owes)}</b>
                    </div>
                    <div className="flex justify-between gap-3 text-[15px] text-muted">
                      <span>{forOrders(d)}</span>
                      <span className={`whitespace-nowrap ${d.waitingDays > 30 ? "font-semibold text-loss" : d.waitingDays >= s.reminderDays ? "font-semibold text-warn" : ""}`}>{d.waitingDays} days</span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <a href={waLink(d.customer.phone, reminder(d))} target="_blank" rel="noopener noreferrer" className={btnWhatsApp}>Remind on WhatsApp</a>
                      <Link href={`/dues?c=${d.customer.id}#pay`} scroll className={btnSmall}>Got payment</Link>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="tbl min-w-[600px]">
                  <thead>
                    <tr><th>Customer</th><th>For orders</th><th className="r">Owes</th><th>Waiting</th><th>Remind / record</th></tr>
                  </thead>
                  <tbody>
                    {dues.map((d) => (
                      <tr key={d.customer.id} className={selected === d.customer.id ? "bg-ground" : ""}>
                        <td>
                          <Link href={`/customers/${d.customer.id}`} className="font-bold hover:underline">{d.customer.name}</Link>
                          <div className="text-[14px] text-muted">{prettyPhone(d.customer.phone)} · {d.customer.type}</div>
                        </td>
                        <td className="text-[14px]">{forOrders(d)}</td>
                        <td className={`r font-bold ${d.waitingDays > 30 ? "text-loss" : ""}`}>{inr(d.owes)}</td>
                        <td className={d.waitingDays > 30 ? "font-semibold text-loss" : d.waitingDays >= s.reminderDays ? "font-semibold text-warn" : ""}><span className="whitespace-nowrap">{d.waitingDays} days</span></td>
                        <td>
                          <div className="flex gap-1.5">
                            <a href={waLink(d.customer.phone, reminder(d))} target="_blank" rel="noopener noreferrer" className={btnWhatsApp}>WhatsApp</a>
                            <Link href={`/dues?c=${d.customer.id}#pay`} scroll className={btnSmall}>Got payment</Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr><td className="font-bold">Total</td><td><br /></td><td className="r font-bold">{inr(total)}</td><td><br /></td><td><br /></td></tr>
                  </tfoot>
                </table>
              </div>
              </>
            )}
            <p className="py-3 text-[14px] text-muted">
              Customers who owe over {inr(s.creditLimit)} get a warning when you take their next order. Change this in Settings.
            </p>
          </div>

          <div className="card">
            <h2 className="mb-2 text-[19px] font-bold leading-snug">You owe (mandi purchases not fully paid)</h2>
            {suppliers.length === 0 ? (
              <p className="pb-4 text-sm text-muted">All purchases are paid.</p>
            ) : (
              <table className="tbl">
                <thead><tr><th>Date</th><th>Mandi</th><th className="r">Bill</th><th className="r">Still to pay</th><th /></tr></thead>
                <tbody>
                  {suppliers.map((p) => (
                    <tr key={p.id}>
                      <td>{shortDate(p.date)}</td>
                      <td>{p.mandi || "—"}</td>
                      <td className="r">{inr(p.total)}</td>
                      <td className="r font-bold">{inr(p.total - p.amountPaid)}</td>
                      <td className="r"><QuickAction action={markPurchasePaid} hidden={{ id: p.id }} className={btnSmall}>Mark paid</QuickAction></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:gap-5">
          <div className="card" id="pay">
            <h2 className="mb-3 text-[19px] font-bold leading-snug">Record a payment</h2>
            <ActionForm action={recordPayment} className="flex flex-col gap-3" key={selected}>
              <div>
                <label htmlFor="customerId" className="mb-1 block text-[14px] font-medium text-ink-2">Customer</label>
                <select id="customerId" name="customerId" defaultValue={selected || ""} className="inp" required>
                  <option value="">Choose…</option>
                  {dues.length > 0 && (
                    <optgroup label="Owe you money">
                      {dues.map((d) => <option key={d.customer.id} value={d.customer.id}>{d.customer.name} · owes {inr(d.owes)}</option>)}
                    </optgroup>
                  )}
                  <optgroup label="All customers">
                    {allCustomers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </optgroup>
                </select>
              </div>
              <div className="grid grid-cols-[2fr_3fr] gap-2.5">
                <div>
                  <label htmlFor="amount" className="mb-1 block text-[14px] font-medium text-ink-2">Amount got (₹)</label>
                  <input id="amount" name="amount" type="number" step="1" min="1" inputMode="decimal" className="inp" defaultValue={dues.find((d) => d.customer.id === selected)?.owes.toFixed(0) ?? ""} required />
                </div>
                <div>
                  <label htmlFor="date" className="mb-1 block text-[14px] font-medium text-ink-2">Date</label>
                  <input id="date" name="date" type="date" className="inp" defaultValue={today} />
                </div>
              </div>
              <div>
                <label htmlFor="method" className="mb-1 block text-[14px] font-medium text-ink-2">How</label>
                <select id="method" name="method" className="inp" defaultValue="UPI">
                  <option>UPI</option><option>Cash</option><option>Bank</option><option>Cheque</option>
                </select>
              </div>
              <input name="note" aria-label="Note" placeholder="Note (optional)" className="inp" />
              <SubmitButton>Save payment</SubmitButton>
            </ActionForm>
          </div>
          {recent.length > 0 && (
            <div className="card">
              <h2 className="mb-2 text-[15px] font-bold">Last payments</h2>
              {recent.map(({ p, name }) => (
                <div key={p.id} className="flex items-center justify-between gap-2 border-t border-line-soft py-2 text-sm first:border-t-0">
                  <div><b>{name}</b><div className="text-[14px] text-muted">{shortDate(p.date)} · {p.method}</div></div>
                  <div className="flex items-center gap-3">
                    <b className="text-gain">{inr(p.amount)}</b>
                    <QuickAction action={deletePayment} hidden={{ id: p.id }} confirm="Delete this payment?" className="text-[14px] text-muted underline">Undo</QuickAction>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
