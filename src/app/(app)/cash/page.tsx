import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { cashBetween, cashByPurchase, cashOutBetween, moneyNow } from "@/lib/cash";
import { addDays, addMonths, endOfMonth, fullDate, isDate, startOfMonth, startOfWeek, todayIST } from "@/lib/dates";
import { inr } from "@/lib/format";
import { ensureRecurringExpenses } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { QuickAction } from "@/components/action-form";
import { MoneyMap } from "@/components/money-map";
import { ChipLink, Empty, Field, Notice, PageHeader, Section, Stat, Sum, btnOutline } from "@/components/ui";
import { deleteCashEntry } from "../actions";
import { CashForm } from "./cash-form";
import { CashOut } from "./cash-out";
import { Purchases } from "./purchases";
import { ScrollToDates } from "./scroll-to-dates";

export default async function CashPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; all?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  await ensureRecurringExpenses();
  const today = todayIST();
  let from = isDate(sp.from) ? sp.from : startOfMonth(today);
  let to = isDate(sp.to) ? sp.to : today;
  if (to > today) to = today;
  if (from > to) [from, to] = [to, from];
  const s = await getSettings();
  const [c, out, now, byPurchase] = await Promise.all([cashBetween(from, to), cashOutBetween(from, to), moneyNow(s), cashByPurchase(s)]);
  const lastMonth = addMonths(startOfMonth(today), -1);
  const ranges = [
    { label: "Today", from: today, to: today },
    { label: "Yesterday", from: addDays(today, -1), to: addDays(today, -1) },
    { label: "This week", from: startOfWeek(today), to: today },
    { label: "This month", from: startOfMonth(today), to: today },
    { label: "Last month", from: lastMonth, to: endOfMonth(lastMonth) },
  ];
  const db = await getDb();
  const entries = await db.select().from(cashEntries).orderBy(desc(cashEntries.date), desc(cashEntries.id));
  const rounds = now.putIn > 0 ? now.garlicBought / now.putIn : 0;

  return (
    <div>
      <PageHeader title="Cash flow" sub="Sales bring cash in. The same cash buys the next garlic and pays your expenses." right={<Link href="#add" className={`${btnOutline} w-full sm:w-auto lg:hidden`}>Add investment</Link>} />

      {now.putIn === 0 && (
        <div className="mb-6"><Notice>Start by adding the money you invested for your first garlic. Until then the cash here is too low. <Link href="#add" className="font-semibold text-brand underline">Add it now</Link></Notice></div>
      )}
      {now.putIn > 0 && now.cash < 0 && (
        <div className="mb-6"><Notice tone="red">More cash has gone out than came in, which can&apos;t happen. Add any money you put in later, or check that customer payments are written.</Notice></div>
      )}

      <div className="figures">
        <Stat label="Cash remaining today" value={inr(now.cash)} tone={now.cash < 0 ? "red" : "plain"} sub="Cash and bank together" />
        <Stat label="You put in" value={inr(now.putIn)} sub={now.takenOut > 0 ? `and took out ${inr(now.takenOut)}` : "Nothing taken out"} />
        <Stat label="Garlic bought with it" value={inr(now.garlicBought)} sub={rounds >= 1.05 ? `Your money went round ${rounds.toFixed(1)} times` : "Paid so far"} />
        <Stat label={now.grown < 0 ? "Business is down by" : "Business has grown by"} value={inr(Math.abs(now.grown))} tone={now.grown < 0 ? "red" : "plain"} sub="Compared with what you put in" />
      </div>

      <Purchases rounds={byPurchase.rounds} other={byPurchase.other} putIn={now.putIn} cash={now.cash} all={sp.all === "1"} today={today} />

      <section className="card mb-5 scroll-mt-20" id="dates">
        <ScrollToDates range={from + to} />
        <h2 className="text-[19px] font-bold leading-snug">Pick the dates to check</h2>
        <p className="mb-3 mt-1 text-[15px] text-muted">See what came in and every payment that went out on those days.</p>
        <div className="pick mb-4">
          {ranges.map((x) => <ChipLink key={x.label} href={`/cash?from=${x.from}&to=${x.to}`} on={x.from === from && x.to === to}>{x.label}</ChipLink>)}
        </div>
        <form action="/cash#dates" className="grid grid-cols-2 items-end gap-3 sm:flex">
          <Field label="From" htmlFor="d-from"><input key={from} id="d-from" name="from" type="date" className="inp" defaultValue={from} max={today} required /></Field>
          <Field label="To" htmlFor="d-to"><input key={to} id="d-to" name="to" type="date" className="inp" defaultValue={to} max={today} required /></Field>
          <button className={`${btnOutline} col-span-2`}>Show these dates</button>
        </form>
      </section>

      <div className="mb-5 grid items-start gap-4 lg:gap-5 lg:grid-cols-5">
        <Section title={from === to ? fullDate(from) : `${fullDate(from)} to ${fullDate(to)}`} className="lg:col-span-2">
          <Sum label="Cash at the start" value={c.opening} />
          <h3 className="mt-4 font-bold">Came in</h3>
          <Sum label="Collected from customers" value={c.collected} sign="+" />
          <Sum label="You put in" value={c.putIn} sign="+" />
          <h3 className="mt-4 font-bold">Went out</h3>
          <Sum label="New garlic (paid part)" value={c.garlic} sign="−" />
          <Sum label="Labour paid" value={c.labour} sign="−" />
          <Sum label="Packing" value={c.packing} sign="−" />
          <Sum label="Delivery" value={c.delivery} sign="−" />
          <Sum label="Rent, bills and other expenses" value={c.expenses} sign="−" />
          <Sum label="You took out" value={c.takenOut} sign="−" />
          <div className="mt-3"><Sum total label={to === today ? "Cash remaining" : "Cash at the end"} value={c.closing} /></div>
          <p className="mt-3 text-[15px] text-muted">
            {c.closing >= c.opening ? `Cash went up by ${inr(c.closing - c.opening)}` : `Cash went down by ${inr(c.opening - c.closing)}`}. This is not the same as profit: money in unsold garlic or unpaid bills is not cash yet. Packing and delivery are counted on the order date.
          </p>
        </Section>

        <CashOut rows={out} collected={c.collected} />
      </div>

      <div className="mb-5"><MoneyMap m={now} /></div>

      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
          <Section title="Add investment or take money out" id="add"><CashForm today={today} /></Section>
          <Section title="Your entries">
            {entries.length === 0 ? (
              <Empty>Nothing written yet.</Empty>
            ) : (
              entries.map((e) => (
                <div key={e.id} className="flex items-baseline justify-between gap-3 border-b border-line-soft py-3 last:border-0">
                  <span>
                    {e.note || (e.kind === "in" ? "Money put in" : "Money taken out")}
                    <span className="block text-[14px] text-muted">{fullDate(e.date)}</span>
                  </span>
                  <span className="whitespace-nowrap text-right">
                    <b>{e.kind === "in" ? "+" : "−"} {inr(e.amount)}</b>
                    <span className="block text-[14px]"><QuickAction action={deleteCashEntry} hidden={{ id: e.id }} confirm="Delete this entry? Your cash will change." className="text-muted underline">Delete</QuickAction></span>
                  </span>
                </div>
              ))
            )}
          </Section>
      </div>
    </div>
  );
}
