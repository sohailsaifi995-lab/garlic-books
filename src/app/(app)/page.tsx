import Link from "next/link";
import { and, asc, eq, lte, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { customers, orders } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { cashBetween, moneyNow } from "@/lib/cash";
import { addDays, endOfMonth, longDay, shortDate, startOfMonth, startOfWeek, todayIST } from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { orderTotals } from "@/lib/calc";
import { openFrom } from "@/lib/closing";
import { currentCosts, customerStats, duesList, ensureRecurringExpenses, ordersBetween, packingToWrite, profitBetween, stockLevels, weeklySeries } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { HideableChart, MoneyBars } from "@/components/charts";
import { Icon } from "@/components/icons";
import { ChipLink, Empty, PageHeader, Section, Sum } from "@/components/ui";

const link = "font-semibold text-brand underline-offset-2 hover:underline";

const ACTIONS = [
  { label: "Got payment", href: "/dues#pay", icon: "dues" },
  { label: "Write peeling", href: "/stock#peel", icon: "bulb" },
  { label: "Add purchase", href: "/stock#buy", icon: "stock" },
  { label: "Add expense", href: "/expenses#add", icon: "expenses" },
];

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
  const flow = await cashBetween(startOfMonth(today), today);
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
  const packs = await packingToWrite();
  if (packs.length) todo.push({ node: <>Packing cost is not written for {packs.length === 1 ? `your ${shortDate(packs[0].date)} purchase` : `${packs.length} purchases`}, so profit looks too high. <Link href="/cash?all=1" className={link}>Write it in Cash flow</Link></> });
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

      <nav aria-label="Quick actions" className="mb-5 grid grid-cols-4 gap-2 sm:gap-3">
        {ACTIONS.map((a) => (
          <Link key={a.href} href={a.href} className="press flex flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-3 text-center text-[14px] font-semibold leading-tight sm:h-14 sm:flex-row sm:gap-2.5 sm:py-0 sm:text-[16px] border border-line bg-white hover:border-brand hover:bg-brand-soft">
            <Icon name={a.icon} size={22} className="text-brand" />{a.label}
          </Link>
        ))}
      </nav>

      <div className="mb-5 grid gap-4 lg:grid-cols-3 lg:gap-5">
        <Link href="/cash" className="dark-panel press flex flex-col p-5 lg:p-6">
          <span className="text-side-text">Cash remaining</span>
          <span className={`mt-1 text-[42px] font-extrabold leading-none ${money.cash < 0 ? "text-[#ffc4b8]" : ""}`}>{inr(money.cash)}</span>
          <span className="mt-auto grid grid-cols-2 gap-3 pt-6">
            <span><span className="block text-[14px] text-side-text">Came in this month</span><b className="text-[19px]">{inr(flow.collected + flow.putIn)}</b></span>
            <span><span className="block text-[14px] text-side-text">Went out</span><b className="text-[19px]">{inr(flow.garlic + flow.labour + flow.packing + flow.delivery + flow.expenses + flow.takenOut)}</b></span>
          </span>
        </Link>

        <Link href="/stock" className="card press flex flex-col hover:!border-brand">
          <span className="text-muted">Garlic lasts</span>
          <span className={`mt-1 text-[32px] font-bold leading-none ${daysLeft !== null && daysLeft < 2 ? "text-loss" : ""}`}>{daysLeft === null ? "—" : `${daysLeft} day${daysLeft === 1 ? "" : "s"}`}</span>
          {daysLeft !== null && (
            <span className="my-3 flex flex-wrap gap-0.5" aria-hidden="true">
              {Array.from({ length: Math.min(14, Math.max(7, daysLeft)) }, (_, i) => (
                <Icon key={i} name="bulb" size={25} className={i < daysLeft ? (daysLeft < 3 ? "text-loss" : "text-brand") : "text-line"} />
              ))}
            </span>
          )}
          <span className="mt-auto grid grid-cols-2 gap-3">
            <span><span className="block text-[14px] text-muted">Peeled, ready</span><b className={`text-[19px] ${short > 0 ? "text-loss" : ""}`}>{kg(peeled)}</b></span>
            <span><span className="block text-[14px] text-muted">Raw</span><b className="text-[19px]">{kg(raw)}</b></span>
          </span>
        </Link>

        <Link href="/dues" className="card press flex flex-col hover:!border-brand">
          <span className="text-muted">Customers owe you</span>
          <span className="mt-1 text-[32px] font-bold leading-none">{inr(money.owedToYou)}</span>
          <span className="mt-auto block pt-4">
            {dues.length === 0 && <span className="text-muted">Everyone has paid.</span>}
            {[...dues].sort((a, b) => b.owes - a.owes).slice(0, 3).map((d) => (
              <span key={d.customer.id} className="flex justify-between gap-3 border-t border-line-soft py-1.5 text-[15px]"><span className="truncate">{d.customer.name}</span><b>{inr(d.owes)}</b></span>
            ))}
          </span>
        </Link>
      </div>

      <div className="mb-5 grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <Section title={todo.length ? `To do (${Math.min(6, todo.length)})` : "To do"}>
          {todo.length === 0 ? (
            <Empty>Nothing needs you right now.</Empty>
          ) : (
            <ul>
              {todo.slice(0, 6).map((t, i) => (
                <li key={i} className="flex gap-3 border-b border-line-soft py-3 last:border-0 last:pb-0">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${t.red ? "bg-loss-soft text-loss" : "bg-warn-soft text-warn"}`}><Icon name={t.red ? "alert" : "clock"} size={20} /></span>
                  <span className="self-center">{t.node}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={toDeliver.length ? `Deliver by tomorrow: ${kg(deliverKg)}` : "Deliver by tomorrow"} right={<Link href="/deliveries" className="text-[15px] font-semibold text-brand hover:underline">All deliveries</Link>}>
          {toDeliver.length === 0 ? (
            <Empty>Nothing left to deliver. <Link href="/orders/new" className={link}>Write a new order</Link></Empty>
          ) : (
            <ul>
              {toDeliver.slice(0, 6).map(({ o, c }) => (
                <li key={o.id} className="border-b border-line-soft last:border-0">
                  <Link href={`/orders/${o.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-brand">
                    <span><b>{c.name}</b> <span className={o.deliveryDate < today ? "font-semibold text-loss" : "text-muted"}>{o.deliveryDate < today ? `late, due ${shortDate(o.deliveryDate)}` : o.deliveryDate === today ? "today" : "tomorrow"}</span></span>
                    <span className="flex items-center gap-1 whitespace-nowrap font-bold">{kg(o.kg)}<Icon name="next" size={18} className="text-muted" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {toDeliver.length > 6 && <p className="pt-2 text-[15px] text-muted">and {toDeliver.length - 6} more</p>}
        </Section>
      </div>

      <div className="mb-5 grid items-start gap-4 lg:gap-5 lg:grid-cols-5">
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
            <MoneyBars data={weeks} height={280} bars={[{ key: "sales", name: "Sales", color: "var(--color-c5)" }, { key: "profit", name: "Profit", color: "var(--color-c1)" }]} />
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
