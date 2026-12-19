import Link from "next/link";
import { and, gte, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { addDays, endOfMonth, longDay, shortDate, startOfMonth, startOfWeek, todayIST } from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { orderTotals } from "@/lib/calc";
import {
  currentCosts,
  customerStats,
  duesList,
  ensureRecurringExpenses,
  noLossKg,
  ordersBetween,
  profitBetween,
  stockLevels,
  weeklySeries,
} from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { HideableChart, MoneyBars } from "@/components/charts";
import { Card, CardTitle, ChipLink, Empty, Stat } from "@/components/ui";
import { Icon } from "@/components/icons";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireOwner();
  const { p = "month" } = await searchParams;
  await ensureRecurringExpenses();
  const s = await getSettings();
  const today = todayIST();
  const from = p === "today" ? today : p === "week" ? startOfWeek(today) : startOfMonth(today);
  const to = p === "month" ? endOfMonth(today) : today;
  const period = await profitBetween(from, to);
  const month = p === "month" ? period : await profitBetween(startOfMonth(today), endOfMonth(today));
  const lastMonthStart = startOfMonth(addDays(startOfMonth(today), -1));
  const lastMonth = p === "month" ? await profitBetween(lastMonthStart, endOfMonth(lastMonthStart)) : null;
  const stock = await stockLevels();
  const costs = await currentCosts(s);
  const weeks = weeklySeries(month, today);
  const noLoss = noLossKg(month, s.usualPrice, costs.total + s.deliveryCostPerOrder / 10);
  const stats = await customerStats();
  const dues = await duesList();
  const duesTotal = dues.reduce((a, d) => a + d.owes, 0);

  const db = await getDb();
  const tomorrow = addDays(today, 1);
  const [tm] = await db
    .select({ kg: sql<number>`coalesce(sum(${orders.kg}),0)`, n: sql<number>`count(*)` })
    .from(orders)
    .where(and(gte(orders.deliveryDate, today), lte(orders.deliveryDate, tomorrow), sql`${orders.deliveryStatus} <> 'delivered'`));
  const pendingKg = Number(tm.kg);
  const shortBy = pendingKg - stock.peeled;
  const late = stats.filter((c) => c.lateDays > 0 && c.freq !== "quiet").sort((a, b) => b.lateDays - a.lateDays);
  const quiet = stats.filter((c) => c.freq === "quiet");
  const latest = (await ordersBetween(addDays(today, -365), addDays(today, 30))).slice(0, 6);

  const change = lastMonth && lastMonth.profit !== 0 ? ((period.profit - lastMonth.profit) / Math.abs(lastMonth.profit)) * 100 : null;
  const keepPer100 = period.sales > 0 ? (period.profit / period.sales) * 100 : 0;
  const periodLabel = p === "today" ? "today" : p === "week" ? "this week" : "this month";

  const alerts: { tone: "red" | "amber"; node: React.ReactNode }[] = [];
  if (shortBy > 0)
    alerts.push({
      tone: "red",
      node: (
        <>
          Today and tomorrow you deliver <b>{kg(pendingKg)}</b> but have {kg(Math.max(0, stock.peeled))} peeled.{" "}
          <Link href="/stock#peel" className="font-semibold underline">
            Peel about {kg(Math.ceil(shortBy / (1 - (stock.realWastage ?? s.wastagePct) / 100)))} raw
          </Link>
        </>
      ),
    });
  else if (stock.peeled < s.lowStockKg)
    alerts.push({ tone: "amber", node: <>Peeled stock is low: <b>{kg(stock.peeled)}</b>. Peel some raw garlic soon.</> });
  if (stock.raw < s.lowStockKg)
    alerts.push({ tone: "amber", node: <>Raw garlic is low: <b>{kg(stock.raw)}</b>. Time to go to the mandi.</> });
  if (duesTotal > 0)
    alerts.push({
      tone: "amber",
      node: (
        <>
          <b>{inr(duesTotal)}</b> to collect from {dues.length} customer{dues.length > 1 ? "s" : ""}.{" "}
          <Link href="/dues" className="font-semibold underline">
            Send reminders
          </Link>
        </>
      ),
    });
  for (const c of late.slice(0, 2))
    alerts.push({
      tone: "amber",
      node: (
        <>
          <Link href={`/customers/${c.id}`} className="font-bold underline">
            {c.name}
          </Link>{" "}
          usually orders every {c.avgGap} days. {c.lateDays} day{c.lateDays > 1 ? "s" : ""} late.
        </>
      ),
    });
  for (const c of quiet.slice(0, 2))
    alerts.push({
      tone: "red",
      node: (
        <>
          <Link href={`/customers/${c.id}`} className="font-bold underline">
            {c.name}
          </Link>{" "}
          has not ordered for {c.daysSinceLast} days. Call them.
        </>
      ),
    });
  if (month.lossOrders.length)
    alerts.push({
      tone: "red",
      node: (
        <>
          <b>{month.lossOrders.length} order{month.lossOrders.length > 1 ? "s" : ""}</b> lost money this month.{" "}
          <Link href="/profit" className="font-semibold underline">
            See why
          </Link>
        </>
      ),
    });
  if (!costs.hasPurchase)
    alerts.unshift({
      tone: "amber",
      node: (
        <>
          Add your first garlic purchase so the app knows your cost.{" "}
          <Link href="/stock" className="font-semibold underline">
            Add purchase
          </Link>
        </>
      ),
    });

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm text-muted">{longDay(today)}</div>
          <h1 className="text-[26px] font-extrabold lg:text-[30px]">Home</h1>
        </div>
        <div className="flex gap-2">
          <ChipLink href="/?p=today" on={p === "today"}>Today</ChipLink>
          <ChipLink href="/?p=week" on={p === "week"}>This week</ChipLink>
          <ChipLink href="/?p=month" on={p === "month"}>This month</ChipLink>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="col-span-2 lg:col-span-1">
          <Stat
            tone="green"
            label={`Profit ${periodLabel} (after all costs)`}
            value={inr(period.profit)}
            sub={change !== null ? `${change >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(change))}% vs last month` : `${period.orders} orders`}
          />
        </div>
        <Stat label="Sales" value={inr(period.sales)} sub={`${period.orders} orders`} />
        <Stat label="Peeled garlic sold" value={kg(period.kg)} sub={period.kg ? `Avg ${inr(period.sales / period.kg)} per kg` : "—"} />
        <div className="col-span-2 lg:col-span-1">
          <Stat label="You keep from every ₹100" value={inr(keepPer100)} sub="After garlic, packing, rent" />
        </div>
      </div>

      {/* Phone quick buttons */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:hidden">
        <QuickTile href="/orders/new" icon="plus" label="New order" yellow />
        <QuickTile href="/deliveries" icon="deliveries" label="Deliveries" />
        <QuickTile href="/dues" icon="dues" label={`To collect · ${inr(duesTotal)}`} />
        <QuickTile href="/stock" icon="stock" label="Add purchase" />
        <QuickTile href="/expenses" icon="expenses" label="Add expense" />
        <QuickTile href="/calculator" icon="calculator" label="Calculator" />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <HideableChart
            id="home-weeks"
            title="Sales and profit every week"
            enabled={s.showGraphs}
            summary={
              weeks.length
                ? `Best week: ${[...weeks].sort((a, b) => b.sales - a.sales)[0].label}, ${inr([...weeks].sort((a, b) => b.sales - a.sales)[0].sales)} sales.`
                : "No sales yet this month."
            }
          >
            <MoneyBars
              data={weeks}
              bars={[
                { key: "sales", name: "Sales", color: "#a9cdb7" },
                { key: "profit", name: "Profit", color: "#1f5a3d" },
              ]}
            />
            <p className="mt-1 text-xs text-muted">This month. Profit counts each week&apos;s share of rent & bills.</p>
          </HideableChart>
        </div>
        <div className="flex flex-col gap-4">
          <Card>
            <CardTitle right={<Link href="/stock" className="text-sm font-semibold text-brand">Open stock</Link>}>Garlic in stock</CardTitle>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-ground p-3">
                <div className="text-[13px] text-muted">Peeled, ready</div>
                <div className={`text-2xl font-extrabold ${stock.peeled < s.lowStockKg ? "text-warn" : ""}`}>{kg(stock.peeled)}</div>
              </div>
              <div className="rounded-xl bg-ground p-3">
                <div className="text-[13px] text-muted">Raw</div>
                <div className="text-2xl font-extrabold">{kg(stock.raw)}</div>
              </div>
            </div>
            <p className="mt-2 text-[13px] text-muted">
              {kg(stock.raw)} raw gives about {kg(stock.raw * (1 - (stock.realWastage ?? s.wastagePct) / 100))} peeled
            </p>
          </Card>
          <Card>
            <CardTitle>Costs covered this month</CardTitle>
            {noLoss === null ? (
              <p className="text-sm text-loss">Your price is below your cost per kg, so you can&apos;t cover rent at this price.</p>
            ) : (
              <>
                <p className="text-sm text-ink-2">
                  Sell <b>{kg(Math.ceil(noLoss))}</b> to cover rent, bills and garlic. Sold {kg(month.kg)}.
                </p>
                <div className="my-2 h-2.5 rounded-full bg-line">
                  <div className="h-full rounded-full bg-brand-mid" style={{ width: `${Math.min(100, noLoss > 0 ? (month.kg / noLoss) * 100 : 100)}%` }} />
                </div>
                <p className={`text-sm font-semibold ${month.kg >= noLoss ? "text-gain" : "text-warn"}`}>
                  {month.kg >= noLoss ? "Done. Every kg now is profit." : `${kg(Math.ceil(noLoss - month.kg))} more to go.`}
                </p>
              </>
            )}
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle right={<Link href="/orders" className="text-sm font-semibold text-brand">All orders</Link>}>Latest orders</CardTitle>
          {latest.length === 0 ? (
            <Empty>
              No orders yet. <Link href="/orders/new" className="font-semibold text-brand underline">Make your first order</Link>
            </Empty>
          ) : (
            <>
            <div className="flex flex-col lg:hidden">
              {latest.map((o) => {
                const t = orderTotals(o);
                return (
                  <Link key={o.id} href={`/orders/${o.id}`} className="flex items-center justify-between gap-3 border-t border-line-soft py-2.5 first:border-t-0">
                    <div>
                      <div className="font-semibold">{o.customer.name}</div>
                      <div className="text-[13px] text-muted">{shortDate(o.date)} · {o.kg} kg × {inr(o.rate)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold">{inr(t.sale)}</div>
                      <div className={`text-[13px] font-semibold ${t.profit < 0 ? "text-loss" : "text-gain"}`}>{t.profit >= 0 ? "+" : ""}{inr(t.profit)}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
            <div className="-mx-2 hidden overflow-x-auto lg:block">
              <table className="tbl min-w-[520px]">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Garlic</th>
                    <th className="r">Amount</th>
                    <th className="r">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {latest.map((o) => {
                    const t = orderTotals(o);
                    return (
                      <tr key={o.id}>
                        <td>{shortDate(o.date)}</td>
                        <td>
                          <Link href={`/orders/${o.id}`} className="font-semibold hover:underline">{o.customer.name}</Link>{" "}
                          <span className="text-muted">· {o.customer.type}</span>
                        </td>
                        <td>{o.kg} kg × {inr(o.rate)}</td>
                        <td className="r">{inr(t.sale)}</td>
                        <td className={`r font-semibold ${t.profit < 0 ? "text-loss" : "text-gain"}`}>
                          {t.profit >= 0 ? "+" : ""}{inr(t.profit)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </Card>
        <Card>
          <CardTitle>Needs your attention</CardTitle>
          {alerts.length === 0 ? (
            <p className="text-sm text-gain">All good. Nothing needs you right now.</p>
          ) : (
            <ul>
              {alerts.slice(0, 7).map((a, i) => (
                <li key={i} className="flex gap-3 border-t border-line-soft py-3 text-sm first:border-t-0 first:pt-0">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${a.tone === "red" ? "bg-loss" : "bg-[#d9a21b]"}`} />
                  <div>{a.node}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function QuickTile({ href, icon, label, yellow }: { href: string; icon: string; label: string; yellow?: boolean }) {
  return (
    <Link
      href={href}
      className={`flex min-h-[84px] flex-col gap-2 rounded-2xl border p-3.5 text-[15px] font-semibold ${
        yellow ? "border-amber bg-warn-soft" : "border-line bg-white"
      }`}
    >
      <span className="text-brand"><Icon name={icon} size={26} /></span>
      {label}
    </Link>
  );
}
