import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { orderTotals } from "@/lib/calc";
import { addMonths, endOfMonth, isDate, monthLabel, shortDate, startOfMonth, todayIST } from "@/lib/dates";
import { inr } from "@/lib/format";
import { ordersBetween } from "@/lib/queries";
import { ChipLink, Empty, PageHeader, btnPrimary, btnSmall } from "@/components/ui";

const PAY: Record<string, string> = { paid: "Paid", later: "Pay later", part: "Part paid" };
const DEL: Record<string, string> = { to_pack: "To pack", packed: "Packed", out: "Out", delivered: "Delivered" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ m?: string; f?: string; q?: string }> }) {
  const user = await requireUser();
  const owner = user.role === "owner";
  const sp = await searchParams;
  const today = todayIST();
  const month = isDate(sp.m) ? startOfMonth(sp.m) : startOfMonth(today);
  const f = sp.f ?? "all";
  const q = (sp.q ?? "").trim().toLowerCase();
  const all = await ordersBetween(month, endOfMonth(month));
  const rows = all
    .map((o) => ({ o, t: orderTotals(o) }))
    .filter(({ o, t }) => {
      if (f === "unpaid" && o.payStatus === "paid") return false;
      if (f === "loss" && t.profit >= 0) return false;
      if (q && !o.customer.name.toLowerCase().includes(q) && !o.customer.phone.includes(q)) return false;
      return true;
    });
  const unpaidCount = all.filter((o) => o.payStatus !== "paid").length;
  const lossCount = all.filter((o) => orderTotals(o).profit < 0).length;
  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ m: month, f, ...(q ? { q } : {}), ...patch });
    return `/orders?${p.toString()}`;
  };
  const totalSale = rows.reduce((a, r) => a + r.t.sale, 0);
  const totalProfit = rows.reduce((a, r) => a + r.t.profit, 0);
  const totalKg = rows.reduce((a, r) => a + r.o.kg, 0);

  return (
    <div>
      <PageHeader
        title="Orders"
        sub={monthLabel(month)}
        right={<Link href="/orders/new" className={btnPrimary}>+ New order</Link>}
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Link href={qs({ m: addMonths(month, -1) })} className={btnSmall} aria-label="Previous month">‹</Link>
        <span className="px-1 text-sm font-semibold">{monthLabel(month)}</span>
        <Link href={qs({ m: addMonths(month, 1) })} className={btnSmall} aria-label="Next month">›</Link>
        <span className="mx-1" />
        <ChipLink href={qs({ f: "all" })} on={f === "all"}>All {all.length}</ChipLink>
        <ChipLink href={qs({ f: "unpaid" })} on={f === "unpaid"}>Not fully paid {unpaidCount}</ChipLink>
        {owner && <ChipLink href={qs({ f: "loss" })} on={f === "loss"}>Lost money {lossCount}</ChipLink>}
        <form action="/orders" className="ml-auto flex">
          <input type="hidden" name="m" value={month} />
          <input type="hidden" name="f" value={f} />
          <input name="q" defaultValue={q} placeholder="Search name or phone" aria-label="Search orders" className="h-10 w-56 rounded-xl border border-[#d9d4c7] bg-white px-3 text-sm" />
        </form>
      </div>

      {rows.length === 0 ? (
        <Empty>No orders here yet.</Empty>
      ) : (
        <>
          {/* Laptop: table */}
          <div className="card hidden overflow-x-auto !p-0 lg:block">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Bill</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th className="r">Kg</th>
                  <th className="r">Rate</th>
                  <th className="r">Amount</th>
                  <th className="r">Delivery cost</th>
                  {owner && <th className="r">Profit</th>}
                  <th>Payment</th>
                  <th>Delivery</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ o, t }) => (
                  <tr key={o.id} className="hover:bg-[#faf8f3]">
                    <td>{shortDate(o.date)}</td>
                    <td><Link href={`/orders/${o.id}`} className="font-semibold text-brand hover:underline">#{o.billNo}</Link></td>
                    <td><Link href={`/customers/${o.customerId}`} className="font-semibold hover:underline">{o.customer.name}</Link></td>
                    <td>{o.customer.type}</td>
                    <td className="r">{o.kg}</td>
                    <td className="r">{inr(o.rate)}</td>
                    <td className="r">{inr(t.sale)}</td>
                    <td className="r">{inr(o.deliveryCost)}</td>
                    {owner && <td className={`r font-semibold ${t.profit < 0 ? "text-loss" : "text-gain"}`}>{t.profit >= 0 ? "+" : ""}{inr(t.profit)}</td>}
                    <td className={o.payStatus === "paid" ? "" : "font-semibold text-warn"}>{PAY[o.payStatus]}</td>
                    <td>{DEL[o.deliveryStatus]}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="font-bold">Total</td>
                  <td><br /></td>
                  <td><br /></td>
                  <td><br /></td>
                  <td className="r font-bold">{Math.round(totalKg * 10) / 10}</td>
                  <td><br /></td>
                  <td className="r font-bold">{inr(totalSale)}</td>
                  <td><br /></td>
                  {owner && <td className={`r font-extrabold ${totalProfit < 0 ? "text-loss" : "text-gain"}`}>{inr(totalProfit)}</td>}
                  <td><br /></td>
                  <td><br /></td>
                </tr>
              </tfoot>
            </table>
          </div>
          {/* Phone: cards */}
          <div className="flex flex-col gap-2.5 lg:hidden">
            {rows.map(({ o, t }) => (
              <Link key={o.id} href={`/orders/${o.id}`} className="card flex items-center justify-between gap-3 !p-3.5">
                <div>
                  <div className="font-semibold">{o.customer.name}</div>
                  <div className="text-[13px] text-muted">
                    {shortDate(o.date)} · {o.kg} kg × {inr(o.rate)} · <span className={o.payStatus === "paid" ? "" : "font-semibold text-warn"}>{PAY[o.payStatus]}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold">{inr(t.sale)}</div>
                  {owner && <div className={`text-[13px] font-semibold ${t.profit < 0 ? "text-loss" : "text-gain"}`}>{t.profit >= 0 ? "+" : ""}{inr(t.profit)}</div>}
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
