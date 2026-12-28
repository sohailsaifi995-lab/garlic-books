import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { cashBetween, moneyNow } from "@/lib/cash";
import { addMonths, endOfMonth, fullDate, isDate, monthLabel, startOfMonth, todayIST } from "@/lib/dates";
import { inr } from "@/lib/format";
import { ensureRecurringExpenses } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { QuickAction } from "@/components/action-form";
import { MoneyMap } from "@/components/money-map";
import { Empty, Notice, PageHeader, Section, Stat, Sum, btnOutline, btnSmall } from "@/components/ui";
import { deleteCashEntry } from "../actions";
import { CashForm } from "./cash-form";

export default async function CashPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireOwner();
  const { m } = await searchParams;
  await ensureRecurringExpenses();
  const today = todayIST();
  const month = isDate(m) ? startOfMonth(m) : startOfMonth(today);
  const thisMonth = month === startOfMonth(today);
  const c = await cashBetween(month, thisMonth ? today : endOfMonth(month));
  const now = await moneyNow(await getSettings());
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

      <div className="mb-5 grid items-start gap-4 lg:gap-5 lg:grid-cols-5">
        <Section
          title={monthLabel(month)}
          className="lg:col-span-3"
          right={
            <span className="flex gap-1.5">
              <Link href={`/cash?m=${addMonths(month, -1)}`} className={btnSmall} aria-label="Previous month">‹</Link>
              {!thisMonth && <Link href={`/cash?m=${addMonths(month, 1)}`} className={btnSmall} aria-label="Next month">›</Link>}
            </span>
          }
        >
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
          <div className="mt-3"><Sum total label={thisMonth ? "Cash remaining" : "Cash at the end"} value={c.closing} /></div>
          <p className="mt-3 text-[15px] text-muted">
            {c.closing >= c.opening ? `Cash went up by ${inr(c.closing - c.opening)}` : `Cash went down by ${inr(c.opening - c.closing)}`}. This is not the same as profit: money in unsold garlic or unpaid bills is not cash yet. Packing and delivery are counted on the order date.
          </p>
        </Section>

        <div className="flex flex-col gap-4 lg:gap-5 lg:col-span-2">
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

      <MoneyMap m={now} />
    </div>
  );
}
