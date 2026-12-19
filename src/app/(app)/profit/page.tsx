import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { orderTotals } from "@/lib/calc";
import {
  addDays,
  addMonths,
  endOfMonth,
  isDate,
  monthLabel,
  shortDate,
  startOfMonth,
  startOfWeek,
  todayIST,
} from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { currentCosts, ensureRecurringExpenses, noLossKg, profitBetween, weeklySeries } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { HideableChart, MoneyBars } from "@/components/charts";
import { ChipLink, Notice, PageHeader, Stat, btnSmall } from "@/components/ui";

export default async function ProfitPage({ searchParams }: { searchParams: Promise<{ p?: string; m?: string }> }) {
  await requireOwner();
  await ensureRecurringExpenses();
  const sp = await searchParams;
  const per = sp.p === "week" ? "week" : "month";
  const s = await getSettings();
  const today = todayIST();
  const month = isDate(sp.m) ? startOfMonth(sp.m) : startOfMonth(today);
  const [from, to] = per === "week" ? [startOfWeek(today), addDays(startOfWeek(today), 6)] : [month, endOfMonth(month)];
  const pnl = await profitBetween(from, to);
  const monthPnl = per === "month" ? pnl : await profitBetween(startOfMonth(today), endOfMonth(today));
  const prev =
    per === "week"
      ? await profitBetween(addDays(from, -7), addDays(from, -1))
      : await profitBetween(addMonths(month, -1), endOfMonth(addMonths(month, -1)));
  const costs = await currentCosts(s);
  const noLoss = noLossKg(monthPnl, s.usualPrice, costs.total + 2);
  const weeks = weeklySeries(monthPnl, today);

  // by type and by customer
  const types = new Map<string, { kg: number; profit: number }>();
  const cust = new Map<number, { name: string; orders: number; profit: number }>();
  for (const o of pnl.list) {
    const t = orderTotals(o);
    const ty = types.get(o.customer.type) ?? { kg: 0, profit: 0 };
    ty.kg += o.kg;
    ty.profit += t.profit;
    types.set(o.customer.type, ty);
    const cu = cust.get(o.customerId) ?? { name: o.customer.name, orders: 0, profit: 0 };
    cu.orders++;
    cu.profit += t.profit;
    cust.set(o.customerId, cu);
  }
  const custList = [...cust.entries()].sort((a, b) => b[1].profit - a[1].profit);
  const change = prev.profit !== 0 ? ((pnl.profit - prev.profit) / Math.abs(prev.profit)) * 100 : null;
  const keep = pnl.sales > 0 ? (pnl.profit / pnl.sales) * 100 : 0;
  const when = per === "week" ? `${shortDate(from)} – ${shortDate(to)}` : monthLabel(month);

  const rows: [string, number][] = [
    ["Garlic (after peeling wastage)", pnl.garlic],
    ["Packing (panni + sticker)", pnl.packing],
    ["Labour", pnl.labour],
    ["Delivery", pnl.delivery],
    [pnl.fixedLabel, pnl.fixed],
  ];

  return (
    <div>
      <PageHeader
        title="Profit"
        sub={`Money in, money out, what you keep · ${when}`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            {per === "month" && (
              <>
                <Link href={`/profit?m=${addMonths(month, -1)}`} className={btnSmall} aria-label="Previous month">‹</Link>
                <Link href={`/profit?m=${addMonths(month, 1)}`} className={btnSmall} aria-label="Next month">›</Link>
              </>
            )}
            <ChipLink href="/profit?p=week" on={per === "week"}>This week</ChipLink>
            <ChipLink href="/profit" on={per === "month"}>Month</ChipLink>
          </div>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="col-span-2 lg:col-span-1">
          <Stat
            tone="green"
            label="You kept (profit)"
            value={inr(pnl.profit)}
            sub={change !== null ? `${change >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(change))}% vs last ${per}` : `${pnl.orders} orders`}
          />
        </div>
        <Stat label="From every ₹100 of sales" value={inr(keep)} sub="is yours to keep" />
        <Stat label="Profit per kg sold" value={pnl.kg ? inr(pnl.profit / pnl.kg) : "—"} sub={`${kg(pnl.kg)} sold`} />
        <Stat
          label="No-loss point (this month)"
          value={noLoss === null ? "—" : kg(Math.ceil(noLoss))}
          sub={
            noLoss === null ? (
              <span className="text-loss">Price is below cost</span>
            ) : monthPnl.kg >= noLoss ? (
              <span className="font-semibold text-gain">Sold {kg(monthPnl.kg)} · safe</span>
            ) : (
              <span className="font-semibold text-warn">{kg(Math.ceil(noLoss - monthPnl.kg))} more to go</span>
            )
          }
        />
      </div>

      <div className="mb-4 grid items-start gap-4 lg:grid-cols-5">
        <div className="card lg:col-span-2">
          <h2 className="mb-2 text-[17px] font-bold">Where the money went</h2>
          <Line label={`Money from sales (${kg(pnl.kg)})`} value={<b>{inr(pnl.sales)}</b>} first />
          {rows.map(([l, v]) => (
            <Line key={l} label={l} value={`− ${inr(v)}`} muted />
          ))}
          <div className="mt-1 flex justify-between border-t-2 border-ink pt-2.5 text-[17px] font-bold">
            <span>Profit</span>
            <span className={pnl.profit < 0 ? "text-loss" : "text-gain"}>{inr(pnl.profit)}</span>
          </div>
          <Link href="/expenses" className="mt-3 inline-block text-sm font-semibold text-brand">See rent, bills & other expenses ›</Link>
        </div>
        <div className="lg:col-span-3">
          <HideableChart
            id="profit-weeks"
            title={`Profit every week · ${monthLabel(today)}`}
            enabled={s.showGraphs}
            summary={weeks.map((w) => `${w.label}: ${inr(w.profit)}`).join(" · ")}
          >
            <MoneyBars data={weeks} bars={[{ key: "profit", name: "Profit", color: "#2e7d52" }]} />
            <p className="mt-1 text-xs text-muted">After each week&apos;s share of rent & bills.</p>
          </HideableChart>
        </div>
      </div>

      <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">
        <div className="card !px-0 !pb-1">
          <h2 className="px-[18px] text-[17px] font-bold">Profit by customer type</h2>
          <p className="mb-2 px-[18px] text-[13px] text-muted">Before rent and bills</p>
          <table className="tbl">
            <thead><tr><th>Type</th><th className="r">Kg sold</th><th className="r">Profit</th><th className="r">Per kg</th></tr></thead>
            <tbody>
              {[...types.entries()].sort((a, b) => b[1].profit - a[1].profit).map(([t, v]) => (
                <tr key={t}>
                  <td className="font-bold">{t}</td>
                  <td className="r">{Math.round(v.kg * 10) / 10}</td>
                  <td className={`r font-semibold ${v.profit < 0 ? "text-loss" : "text-gain"}`}>{inr(v.profit)}</td>
                  <td className="r">{v.kg ? inr(v.profit / v.kg) : "—"}</td>
                </tr>
              ))}
              {types.size === 0 && <tr><td className="text-muted">No orders</td><td /><td /><td /></tr>}
            </tbody>
          </table>
        </div>
        <div className="card !px-0 !pb-1">
          <h2 className="mb-2 px-[18px] text-[17px] font-bold">Profit from each customer</h2>
          <table className="tbl">
            <thead><tr><th>Customer</th><th className="r">Orders</th><th className="r">Profit</th></tr></thead>
            <tbody>
              {custList.slice(0, 8).map(([id, c]) => (
                <tr key={id}>
                  <td><Link href={`/customers/${id}`} className="hover:underline">{c.name}</Link></td>
                  <td className="r">{c.orders}</td>
                  <td className={`r font-semibold ${c.profit < 0 ? "text-loss" : "text-gain"}`}>{c.profit >= 0 ? "+" : ""}{inr(c.profit)}</td>
                </tr>
              ))}
              {custList.length === 0 && <tr><td className="text-muted">No orders</td><td /><td /></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {pnl.lossOrders.length > 0 && (
        <Notice tone="red">
          <b>{pnl.lossOrders.length} order{pnl.lossOrders.length > 1 ? "s" : ""} lost money</b> in this period:{" "}
          {pnl.lossOrders.slice(0, 5).map((o, i) => (
            <span key={o.id}>
              {i > 0 && " · "}
              <Link href={`/orders/${o.id}`} className="underline">{o.customer.name}</Link> {o.kg} kg at {inr(o.rate)} ({inr(orderTotals(o).profit)})
            </span>
          ))}
          . Small orders often lose money on delivery. Try a minimum order or charge for delivery.
        </Notice>
      )}
    </div>
  );
}

function Line({ label, value, muted, first }: { label: string; value: React.ReactNode; muted?: boolean; first?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-2 text-[15px] ${first ? "" : "border-t border-line-soft"} ${muted ? "text-ink-2" : ""}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
