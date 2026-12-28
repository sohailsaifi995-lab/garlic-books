import Link from "next/link";
import { gte, lte, and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { peelBatches, purchases } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { moneyNow } from "@/lib/cash";
import { orderTotals } from "@/lib/calc";
import { ageBuckets, allocateOverhead, breakEven, buyPlan, cashForecast } from "@/lib/costing";
import { addDays, shortDate, todayIST } from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { currentCosts, duesList, ensureRecurringExpenses, profitBetween, stockLevels, supplierDues } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { MoneyMap } from "@/components/money-map";
import { Empty, Notice, PageHeader } from "@/components/ui";

const DAYS = 28;

export default async function HealthPage() {
  await requireOwner();
  await ensureRecurringExpenses();
  const s = await getSettings();
  const today = todayIST();
  const from = addDays(today, -DAYS + 1);
  const p = await profitBetween(from, today);
  const sub = `Last ${DAYS} days · ${shortDate(from)} – ${shortDate(today)}`;
  if (p.kg <= 0)
    return (
      <div>
        <PageHeader title="Business health" sub={sub} />
        <Empty>Save some orders first. This page then shows what each kg earns.</Empty>
      </div>
    );

  const costs = await currentCosts(s);
  const money = await moneyNow(s);
  const stock = await stockLevels();
  const dues = await duesList();
  const db = await getDb();
  const [buy] = await db.select({ v: sql<number>`coalesce(sum(${purchases.total}),0)` }).from(purchases).where(and(gte(purchases.date, from), lte(purchases.date, today)));
  const [wage] = await db.select({ v: sql<number>`coalesce(sum(${peelBatches.pay}),0)` }).from(peelBatches).where(eq(peelBatches.paid, false));

  // 1. One kg
  const per = (x: number) => x / p.kg;
  const price = per(p.sales);
  const parts = [
    { label: "Garlic", v: per(p.garlic), color: "var(--color-c1)" },
    { label: "Labour", v: per(p.labour), color: "var(--color-c3)" },
    { label: "Packing", v: per(p.packing), color: "var(--color-c4)" },
    { label: "Delivery", v: per(p.delivery), color: "var(--color-c5)" },
    { label: "Spoiled", v: per(p.spoilage), color: "var(--color-loss)" },
    { label: "Rent & bills", v: per(p.fixed), color: "var(--color-c6)" },
    { label: "You keep", v: per(p.profit), color: "var(--color-c2)" },
  ];

  // 2. Business and home orders, 4. customers
  const channel = { b2b: { orders: 0, kg: 0, sales: 0, delivery: 0, profit: 0 }, home: { orders: 0, kg: 0, sales: 0, delivery: 0, profit: 0 } };
  const cust = new Map<number, { id: number; name: string; kg: number; sales: number; profit: number }>();
  for (const o of p.list) {
    const t = orderTotals(o);
    const c = channel[o.b2b ? "b2b" : "home"];
    c.orders++; c.kg += o.kg; c.sales += t.sale; c.delivery += o.deliveryCost; c.profit += t.profit;
    const x = cust.get(o.customerId) ?? { id: o.customerId, name: o.customer.name, kg: 0, sales: 0, profit: 0 };
    x.kg += o.kg; x.sales += t.sale; x.profit += t.profit;
    cust.set(o.customerId, x);
  }
  const target = s.targetMarginPct;
  const customers = allocateOverhead([...cust.values()], p.fixed + p.spoilage)
    .map((c) => ({ ...c, margin: c.sales > 0 ? (c.net / c.sales) * 100 : 0, needed: (c.sales - c.net) / c.kg / (1 - Math.min(99, target) / 100) }))
    .sort((a, b) => b.net - a.net);
  const biggest = [...customers].sort((a, b) => b.sales - a.sales)[0];
  const share = (biggest.sales / p.sales) * 100;

  // 3. Break-even for the same days
  const be = breakEven({ fixed: p.fixed, price, variable: per(p.garlic + p.labour + p.packing + p.delivery + p.spoilage), soldKg: p.kg });

  // 5. Buying, 6. cash, 7. dues
  const dailyKg = p.kg / DAYS;
  const plan = buyPlan({ peeledKg: stock.peeled, rawKg: stock.raw, lossPct: costs.lossPct, ratioPct: costs.ratioPct, dailyKg, coverDays: s.coverDays });
  const weeks = DAYS / 7;
  const paidAtOrder = p.list.reduce((a, o) => a + o.amountPaid, 0);
  const duesTotal = dues.reduce((a, d) => a + d.owes, 0);
  const owed = (await supplierDues()).reduce((a, x) => a + x.total - x.amountPaid, 0) + Number(wage.v);
  const cash = cashForecast({
    opening: money.cash,
    weeklyIn: paidAtOrder / weeks,
    weeklyOut: (Number(buy.v) + p.labour + p.packing + p.delivery + p.fixed) / weeks,
    dues: duesTotal,
    bills: owed,
    weeks: 4,
  });
  const lowest = cash.reduce((a, c) => (c.close < a.close ? c : a));
  const ages = ageBuckets(dues.flatMap((d) => d.open.map((x) => ({ days: Math.max(0, Math.round((Date.parse(today) - Date.parse(x.order.date)) / 86400000)), amount: x.left }))));

  return (
    <div>
      <PageHeader title="Business health" sub={sub} />
      {p.estimated > 0 && (
        <div className="mb-7"><Notice>{p.estimated} of {p.orders} orders use an estimated cost. <Link href="/closing" className="font-semibold underline">Close the week</Link> to make them final.</Notice></div>
      )}

      <div className="mb-5"><MoneyMap m={money} cashLink /></div>

      <section className="card mb-5">
        <h2 className="text-[19px] font-bold leading-snug">Where {inr(price)} goes when you sell 1 kg</h2>
        <div className="my-4 flex h-12 w-full gap-0.5 overflow-hidden rounded-lg" aria-hidden="true">
          {parts.filter((x) => x.v > 0).map((x) => <div key={x.label} style={{ width: `${(x.v / parts.reduce((a, y) => a + Math.max(0, y.v), 0)) * 100}%`, background: x.color }} />)}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4 lg:grid-cols-7">
          {parts.map((x) => (
            <div key={x.label}>
              <dt className="flex items-center gap-1.5 text-[14px] text-muted"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: x.color }} />{x.label}</dt>
              <dd className={`text-xl font-bold ${x.v < 0 ? "text-loss" : ""}`}>{inr(x.v, 2)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mb-5 grid items-start gap-4 lg:gap-5 lg:grid-cols-2">
        <section className="card">
          <h2 className="text-[19px] font-bold leading-snug">Business or home: which pays more?</h2>
          <p className="mb-2 text-[14px] text-muted">Before rent and bills</p>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th /><th className="r">Business (B2B)</th><th className="r">Home</th></tr></thead>
              <tbody>
                {([
                  ["Orders", (c) => String(c.orders)],
                  ["Kg per order", (c) => (c.orders ? kg(c.kg / c.orders) : "—")],
                  ["Price per kg", (c) => (c.kg ? inr(c.sales / c.kg) : "—")],
                  ["Delivery you pay per kg", (c) => (c.kg ? inr(c.delivery / c.kg, 2) : "—")],
                  ["Profit per order", (c) => (c.orders ? inr(c.profit / c.orders) : "—")],
                  ["Profit per kg", (c) => (c.kg ? inr(c.profit / c.kg, 2) : "—")],
                  ["Total profit", (c) => inr(c.profit)],
                ] as [string, (c: typeof channel.b2b) => string][]).map(([l, f]) => (
                  <tr key={l}><td>{l}</td><td className="r font-semibold">{f(channel.b2b)}</td><td className="r font-semibold">{f(channel.home)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <h2 className="mb-2 text-[19px] font-bold leading-snug">No-loss point</h2>
          {be.kg === null ? (
            <p className="text-sm text-loss">Your price is below your cost per kg. Selling more will not help. Raise the price or buy cheaper.</p>
          ) : (
            <>
              <p className="text-[15px]">You must sell <b>{kg(Math.ceil(be.kg))}</b> every {DAYS} days to cover rent and bills. You sold <b>{kg(p.kg)}</b>.</p>
              <div className="my-3 h-3 overflow-hidden rounded-full bg-line-soft"><div className={`h-full ${p.kg >= be.kg ? "bg-gain" : "bg-warn"}`} style={{ width: `${Math.min(100, (p.kg / Math.max(p.kg, be.kg)) * 100)}%` }} /></div>
              {be.safetyPct !== null && (
                <p className={`text-sm font-semibold ${be.safetyPct >= 0 ? "text-gain" : "text-loss"}`}>
                  {be.safetyPct >= 0 ? `Sales can fall ${be.safetyPct.toFixed(0)}% before you make a loss.` : `You need ${kg(Math.ceil(be.kg - p.kg))} more to stop losing money.`}
                </p>
              )}
              <Line label="If rent and bills go up 10%" value={be.ifFixedUp10 === null ? "Always a loss" : kg(Math.ceil(be.ifFixedUp10))} />
              <Line label="If garlic and other costs go up 5%" value={be.ifCostUp5 === null ? "Always a loss" : kg(Math.ceil(be.ifCostUp5))} />
            </>
          )}
        </section>
      </div>

      <section className="card mb-5">
        <h2 className="text-[19px] font-bold leading-snug">Real profit from each customer</h2>
        <p className="mb-2 text-[14px] text-muted">After delivery and a share of rent, bills and spoilage by kg. You want {target}% margin.</p>
        <div className="overflow-x-auto">
          <table className="tbl min-w-[640px]">
            <thead><tr><th>Customer</th><th className="r">Kg</th><th className="r">Price now</th><th className="r">Real profit</th><th className="r">Margin</th><th className="r">Price for {target}%</th></tr></thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id}>
                  <td className="font-bold"><Link href={`/customers/${c.id}`} className="hover:underline">{c.name}</Link></td>
                  <td className="r">{kg(c.kg)}</td>
                  <td className="r">{inr(c.sales / c.kg)}</td>
                  <td className={`r font-semibold ${c.net < 0 ? "text-loss" : "text-gain"}`}>{inr(c.net)}</td>
                  <td className={`r ${c.margin < target ? "text-warn" : ""}`}>{c.margin.toFixed(0)}%</td>
                  <td className="r">{c.margin >= target ? "OK" : inr(Math.ceil(c.needed))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {share > 30 && <p className="py-3 text-sm text-warn">{biggest.name} is {share.toFixed(0)}% of your sales. Losing them would hurt, so find more customers like them.</p>}
      </section>

      <div className="grid items-start gap-4 lg:gap-5 lg:grid-cols-3">
        <section className="card" id="buy">
          <h2 className="mb-2 text-[19px] font-bold leading-snug">Buy and peel</h2>
          <p className="text-[15px]">
            {plan.rawToBuy > 1 ? <>Buy about <b>{kg(Math.ceil(plan.rawToBuy))}</b> raw garlic to cover {s.coverDays} days.</> : <>You have enough garlic for {s.coverDays} days.</>}
          </p>
          <Line label="You sell a day" value={kg(dailyKg)} />
          <Line label="All garlic lasts" value={plan.daysLeft === null ? "—" : `${plan.daysLeft.toFixed(1)} days`} />
          <Line label="Give for peeling each day" value={kg(Math.ceil(plan.giveForOneDay))} />
        </section>

        <section className="card">
          <h2 className="mb-2 text-[19px] font-bold leading-snug">Cash, next 4 weeks</h2>
          <Line label="Cash remaining now" value={inr(money.cash)} />
          {cash.map((c) => <Line key={c.week} label={`End of week ${c.week}`} value={inr(c.close)} bad={c.close < 0} />)}
          {lowest.close < 0 && <p className="mt-2 text-sm font-semibold text-loss">Cash may run short in week {lowest.week}. Collect dues or buy less.</p>}
          <p className="mt-2 text-[14px] text-muted">A careful guess: new credit sales are not counted until paid. <Link href="/cash" className="underline">See cash flow</Link></p>
        </section>

        <section className="card">
          <h2 className="mb-2 text-[19px] font-bold leading-snug">Money to collect: {inr(duesTotal)}</h2>
          {["0–7 days", "8–15 days", "16–30 days", "Over 30 days"].map((l, i) => <Line key={l} label={l} value={inr(ages[i])} bad={i === 3 && ages[i] > 0} />)}
          <Link href="/dues" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">Send reminders</Link>
        </section>
      </div>
    </div>
  );
}

function Line({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className="flex justify-between gap-3 border-t border-line-soft py-2 text-[15px]">
      <span>{label}</span>
      <b className={bad ? "text-loss" : ""}>{value}</b>
    </div>
  );
}
