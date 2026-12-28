import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders, payments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { orderTotals } from "@/lib/calc";
import { shortDate } from "@/lib/dates";
import { inr, kg, prettyPhone, waLink } from "@/lib/format";
import { customerStats } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Notice, PageHeader, TypeTag, btnOutline, btnPrimary } from "@/components/ui";
import { updateCustomer } from "../../actions";

const PAY: Record<string, string> = { paid: "Paid", later: "Pay later", part: "Part paid" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const owner = user.role === "owner";
  const { id } = await params;
  const c = (await customerStats()).find((x) => x.id === Number(id));
  if (!c) notFound();
  const s = await getSettings();
  const db = await getDb();
  const history = await db.select().from(orders).where(eq(orders.customerId, c.id)).orderBy(desc(orders.date), desc(orders.id));
  const pays = await db.select().from(payments).where(eq(payments.customerId, c.id)).orderBy(desc(payments.date));

  return (
    <div>
      <PageHeader title={c.name} back={{ href: "/customers", label: "Customers" }} sub={<TypeTag>{c.type}</TypeTag>} />
      <div className="grid items-start gap-4 lg:gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:gap-5">
          <div className="card flex flex-col gap-3">
            <div className="text-[15px]">
              {prettyPhone(c.phone)}
              {c.altPhone && <> · {prettyPhone(c.altPhone)}</>}
            </div>
            {c.address && <div className="text-sm text-muted">{c.address}</div>}
            <div className="grid grid-cols-2 gap-2">
              <a href={`tel:${c.phone}`} className={btnOutline}>Call</a>
              <Link href={`/orders/new?phone=${c.phone}`} className={btnPrimary + " h-11"}>New order</Link>
            </div>
            <a
              href={waLink(c.phone, `Namaste ${c.name.split(" ")[0]} ji, `)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-center text-sm font-semibold text-brand"
            >
              Message on WhatsApp
            </a>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Box label="Orders" value={`${c.orderCount} · ${kg(c.kg)}`} />
            <Box label="Orders every" value={c.avgGap ? `${c.avgGap} days` : "—"} />
            <Box label="Total paid you" value={inr(c.sales - Math.max(0, c.owes))} />
            {owner ? <Box label="Your profit" value={inr(c.profit)} cls={c.profit < 0 ? "text-loss" : "text-gain"} /> : <Box label="Usual order" value={c.usualKg ? `${c.usualKg} kg` : "—"} />}
            {owner && <Box label="Usual order" value={c.usualKg ? `${c.usualKg} kg · ${inr(c.usualRate ?? 0)}` : "—"} />}
            {owner && <Box label="Owes you" value={c.owes > 0 ? inr(c.owes) : "Nothing"} cls={c.owes > 0 ? "text-warn" : ""} />}
          </div>
          {c.freq === "quiet" ? (
            <Notice tone="red">No order for {c.daysSinceLast} days. Give them a call.</Notice>
          ) : c.lateDays > 0 ? (
            <Notice>Last order {c.daysSinceLast} days ago. They usually order every {c.avgGap} days, so they may call soon.</Notice>
          ) : null}

          <div className="card">
            <h2 className="mb-3 text-[19px] font-bold leading-snug">Edit details</h2>
            <ActionForm action={updateCustomer} className="flex flex-col gap-3" resetOnSuccess={false}>
              <input type="hidden" name="id" value={c.id} />
              <Inp label="Name" name="name" value={c.name} />
              <Inp label="Phone" name="phone" value={c.phone} />
              <Inp label="Other phone" name="altPhone" value={c.altPhone} />
              <Inp label="Address" name="address" value={c.address} />
              <div>
                <label htmlFor="type" className="mb-1 block text-[14px] font-medium text-ink-2">Type</label>
                <select id="type" name="type" defaultValue={c.type} className="inp">
                  {[...new Set([...s.customerTypes, c.type])].map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <Inp label="Notes" name="notes" value={c.notes} />
              <SubmitButton>Save details</SubmitButton>
            </ActionForm>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:gap-5 lg:col-span-2">
          <div className="card">
            <h2 className="mb-2 text-[19px] font-bold leading-snug">Order history</h2>
            {history.length === 0 ? (
              <p className="pb-4 text-sm text-muted">No orders yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="tbl min-w-[520px]">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Garlic</th>
                      <th className="r">Amount</th>
                      <th>Payment</th>
                      {owner && <th className="r">Profit</th>}
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((o) => {
                      const t = orderTotals(o);
                      return (
                        <tr key={o.id}>
                          <td>{shortDate(o.date)}</td>
                          <td>{o.kg} kg × {inr(o.rate)}</td>
                          <td className="r">{inr(t.sale)}</td>
                          <td className={o.payStatus === "paid" ? "" : "font-semibold text-warn"}>{PAY[o.payStatus]}</td>
                          {owner && <td className={`r font-semibold ${t.profit < 0 ? "text-loss" : "text-gain"}`}>{t.profit >= 0 ? "+" : ""}{inr(t.profit)}</td>}
                          <td className="r"><Link href={`/orders/${o.id}`} className="text-sm font-semibold text-brand hover:underline">Bill</Link></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {owner && pays.length > 0 && (
            <div className="card">
              <h2 className="mb-2 text-[19px] font-bold leading-snug">Payments received later</h2>
              <table className="tbl">
                <thead><tr><th>Date</th><th>How</th><th>Note</th><th className="r">Amount</th></tr></thead>
                <tbody>
                  {pays.map((p) => (
                    <tr key={p.id}><td>{shortDate(p.date)}</td><td>{p.method}</td><td>{p.note}</td><td className="r font-semibold">{inr(p.amount)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Box({ label, value, cls = "" }: { label: string; value: string; cls?: string }) {
  return (
    <div className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-line">
      <div className="text-[14px] text-muted">{label}</div>
      <div className={`text-[19px] font-bold leading-snug ${cls}`}>{value}</div>
    </div>
  );
}

function Inp({ label, name, value }: { label: string; name: string; value: string }) {
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-[14px] font-medium text-ink-2">{label}</label>
      <input id={name} name={name} defaultValue={value} className="inp" />
    </div>
  );
}
