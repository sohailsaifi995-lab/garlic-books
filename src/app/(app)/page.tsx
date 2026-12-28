import Link from "next/link";
import { and, asc, eq, lte, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { customers, orders } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { moneyNow } from "@/lib/cash";
import { addDays, endOfMonth, longDay, shortDate, startOfMonth, startOfWeek, todayIST } from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { orderTotals } from "@/lib/calc";
import { openFrom } from "@/lib/closing";
import { currentCosts, customerStats, duesList, ensureRecurringExpenses, ordersBetween, profitBetween, stockLevels, weeklySeries } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { HideableChart, MoneyBars } from "@/components/charts";
import { ChipLink, Empty, PageHeader, Section, Stat, Sum } from "@/components/ui";

const link = "font-semibold text-brand underline-offset-2 hover:underline";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireOwner();
  const { p = "month" } = await searchParams;
  await ensureRecurringExpenses();
  const s = await getSettings();
  const today = todayIST();
  const tomorrow = addDays(today, 1);
  const from = p === "today" ? today : p === "week" ? startOfWeek(today) : startOfMonth(today);
  const period = await profitBetween(from, p === "month" ? endOfMonth(today) : today);
  const month = p === "month" ? period : await profitBetween(startOfMonth(today), endOfMonth(today));
  const weeks = weeklySeries(month, today);
  const stock = await stockLevels();
  const costs = await currentCosts(s);
  const money = await moneyNow(s);
  const dues = await duesList();
  const stats = await customerStats();
  const latest = (await ordersBetween(addDays(today, -365), addDays(today, 30))).slice(0, 6);
  const db = await getDb();
  const toDeliver = await db
    .select({ o: orders, c: customers })
    .from(orders)
    .innerJoin(customers, eq(orders.customerId, customers.id))
    .where(and(lte(orders.deliveryDate, tomorrow), ne(orders.deliveryStatus, "delivered")))
    .orderBy(asc(orders.deliveryDate), asc(orders.id));
  const deliverKg = toDeliver.reduce((a, r) => a + r.o.kg, 0);

  const peeled = Math.max(0, stock.peeled);
  const raw = Math.max(0, stock.raw);
  const allKg = peeled + raw * (1 - costs.lossPct / 100);
  const daysLeft = s.dailyKg > 0 ? Math.floor(allKg / s.dailyKg) : null;
  const short = Math.max(0, -stock.peeled); // every order is already taken out of stock

  // What needs doing, most urgent first
  const todo: { red?: boolean; node: React.ReactNode }[] = [];
  if (!costs.hasPurchase) todo.push({ node: <>Add your first garlic purchase so the app knows your cost. <Link href="/stock" className={link}>Add purchase</Link></> });
  if (money.putIn === 0) todo.push({ node: <>Write the money you invested, so cash in hand is right. <Link href="/cash#add" className={link}>Add investment</Link></> });
  else if (money.cash < 0) todo.push({ red: true, node: <>Your books show more cash going out than you had. Something is missing. <Link href="/cash" className={link}>Check cash flow</Link></> });
  if (short > 0) todo.push({ red: true, node: <>You are {kg(short)} short of peeled garlic for your orders. <Link href="/stock#peel" className={link}>Give {kg(Math.ceil(short / (costs.ratioPct / 100)))} for peeling</Link></> });
  else if (stock.peeled < s.lowStockKg) todo.push({ node: <>Only {kg(peeled)} peeled garlic left. <Link href="/stock#peel" className={link}>Peel more</Link></> });
  if (raw < s.lowStockKg) todo.push({ node: <>Only {kg(raw)} raw garlic left. <Link href="/health#buy" className={link}>See how much to buy</Link></> });
  const open = await openFrom();
  if (open && addDays(open, 7) <= today) todo.push({ node: <>Garlic not weighed since {shortDate(open)}. <Link href="/closing" className={link}>Close the week</Link> to get your real cost.</> });
  const late = dues.filter((d) => d.waitingDays >= s.reminderDays);
  if (late.length) todo.push({ node: <>{inr(late.reduce((a, d) => a + d.owes, 0))} is waiting {s.reminderDays} days or more. <Link href="/dues" className={link}>Remind {late.length === 1 ? late[0].customer.name : `${late.length} customers`}</Link></> });
  if (month.lossOrders.length) todo.push({ red: true, node: <>{month.lossOrders.length} order{month.lossOrders.length > 1 ? "s" : ""} lost money this month. <Link href="/orders?f=loss" className={link}>See which</Link></> });
  for (const c of stats.filter((c) => c.freq === "quiet").slice(0, 2)) todo.push({ node: <><Link href={`/customers/${c.id}`} className={link}>{c.name}</Link> has not ordered for {c.daysSinceLast} days.</> });
  for (const c of stats.filter((c) => c.lateDays > 0 && c.freq !== "quiet").sort((a, b) => b.lateDays - a.lateDays).slice(0, 2))
    todo.push({ node: <><Link href={`/customers/${c.id}`} className={link}>{c.name}</Link> usually orders every {c.avgGap} days and is {c.lateDays} day{c.lateDays > 1 ? "s" : ""} late.</> });

  return (
    <div>
      <PageHeader title={longDay(today)} />

      <div className="figures">
        <Link href="/cash" className="hover:bg-ground"><Stat label="Cash remaining" value={inr(money.cash)} tone={money.cash < 0 ? "red" : "plain"} sub="After garlic, wages and expenses" /></Link>
        <Link href="/dues" className="hover:bg-ground"><Stat label="Customers owe you" value={inr(money.owedToYou)} sub={dues.length ? `${dues.length} customer${dues.length > 1 ? "s" : ""}` : "Everyone has paid"} /></Link>
        <Link href="/stock" className="hover:bg-ground"><Stat label="Peeled, ready to sell" value={kg(peeled)} tone={short > 0 ? "red" : "plain"} sub={`and ${kg(raw)} raw`} /></Link>
        <Link href="/stock" className="hover:bg-ground"><Stat label="Garlic lasts" value={daysLeft === null ? "—" : `${daysLeft} day${daysLeft === 1 ? "" : "s"}`} tone={daysLeft !== null && daysLeft < 2 ? "red" : "plain"} sub={`Selling ${s.dailyKg} kg a day`} /></Link>
      </div>

      <div className="mb-9 grid items-start gap-x-12 gap-y-9 lg:grid-cols-2">
        <Section title={toDeliver.length ? `Deliver by tomorrow: ${kg(deliverKg)}` : "Deliver by tomorrow"} right={<Link href="/deliveries" className="text-[15px] font-medium text-brand hover:underline">All deliveries</Link>}>
          {toDeliver.length === 0 ? (
            <Empty>Nothing left to deliver. <Link href="/orders/new" className={link}>Write a new order</Link></Empty>
          ) : (
            <ul>
              {toDeliver.slice(0, 6).map(({ o, c }) => (
                <li key={o.id}>
                  <Link href={`/orders/${o.id}`} className="flex items-baseline justify-between gap-3 border-b border-line-soft py-2.5 hover:bg-ground">
                    <span><b>{c.name}</b> <span className={o.deliveryDate < today ? "text-loss" : "text-muted"}>{o.deliveryDate < today ? `due ${shortDate(o.deliveryDate)}` : o.deliveryDate === today ? "today" : "tomorrow"}</span></span>
                    <span className="whitespace-nowrap font-semibold">{kg(o.kg)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {toDeliver.length > 6 && <p className="pt-2 text-[15px] text-muted">and {toDeliver.length - 6} more</p>}
        </Section>

        <Section title="To do">
          {todo.length === 0 ? (
            <Empty>Nothing needs you right now.</Empty>
          ) : (
            <ul>
              {todo.slice(0, 6).map((t, i) => (
                <li key={i} className={`border-b border-line-soft py-2.5 ${t.red ? "text-loss" : ""}`}>{t.node}</li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <div className="mb-9 grid items-start gap-x-12 gap-y-9 lg:grid-cols-5">
        <Section title="Profit" className="lg:col-span-2" right={<Link href="/profit" className="text-[15px] font-medium text-brand hover:underline">Full profit page</Link>}>
          <div className="pick mb-3 mt-1">
            <ChipLink href="/?p=today" on={p === "today"}>Today</ChipLink>
            <ChipLink href="/?p=week" on={p === "week"}>This week</ChipLink>
            <ChipLink href="/?p=month" on={p === "month"}>This month</ChipLink>
          </div>
          <Sum label={`Sales, ${kg(period.kg)}`} value={period.sales} />
          <Sum label={period.spoilage > 0 ? "Garlic, with spoiled" : "Garlic"} value={period.garlic + period.spoilage} sign="−" />
          <Sum label="Labour and packing" value={period.labour + period.packing} sign="−" />
          <Sum label="Delivery, paid by you" value={period.delivery} sign="−" />
          <Sum label={period.fixedLabel} value={period.fixed} sign="−" />
          <Sum total label={period.profit < 0 ? "Loss" : "Profit"} value={period.profit} />
          {period.sales > 0 && <p className="mt-2 text-[15px] text-muted">{period.profit >= 0 ? `You keep ${inr((period.profit / period.sales) * 100)} from every ₹100 of sales.` : "Costs are higher than sales."}</p>}
        </Section>
        <div className="lg:col-span-3">
          <HideableChart id="home-weeks" title="Sales and profit by week, this month" enabled={s.showGraphs} summary={weeks.length ? weeks.map((w) => `${w.label}: ${inr(w.profit)}`).join(", ") : "No sales yet this month."}>
            <MoneyBars data={weeks} height={280} bars={[{ key: "sales", name: "Sales", color: "#b4bac2" }, { key: "profit", name: "Profit", color: "#1f3fa8" }]} />
          </HideableChart>
        </div>
      </div>

      <Section title="Latest orders" right={<Link href="/orders" className="text-[15px] font-medium text-brand hover:underline">All orders</Link>}>
        {latest.length === 0 ? (
          <Empty>No orders yet. <Link href="/orders/new" className={link}>Write your first order</Link></Empty>
        ) : (
          <table className="tbl">
            <thead><tr><th>Date</th><th>Customer</th><th className="r hidden sm:table-cell">Kg</th><th className="r hidden sm:table-cell">Rate</th><th className="r">Amount</th><th className="r">Profit</th></tr></thead>
            <tbody>
              {latest.map((o) => {
                const t = orderTotals(o);
                return (
                  <tr key={o.id}>
                    <td className="whitespace-nowrap">{shortDate(o.date)}</td>
                    <td><Link href={`/orders/${o.id}`} className="font-semibold hover:underline">{o.customer.name}</Link></td>
                    <td className="r hidden sm:table-cell">{o.kg}</td>
                    <td className="r hidden sm:table-cell">{inr(o.rate)}</td>
                    <td className="r">{inr(t.sale)}</td>
                    <td className={`r font-semibold ${t.profit < 0 ? "text-loss" : ""}`}>{inr(t.profit)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  );
}
