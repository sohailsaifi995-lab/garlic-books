import { and, desc, gte, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { closings, orders } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { openFrom, openPeriod } from "@/lib/closing";
import { addDays, endOfMonth, isDate, shortDate, todayIST } from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { QuickAction } from "@/components/action-form";
import { HideableChart, MoneyBars } from "@/components/charts";
import { ChipLink, Empty, Notice, PageHeader, btnSmall } from "@/components/ui";
import { undoClosing } from "../actions";
import { ClosingForm } from "./closing-form";

export default async function ClosingPage({ searchParams }: { searchParams: Promise<{ to?: string; locked?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const s = await getSettings();
  const today = todayIST();
  const db = await getDb();
  const history = await db.select().from(closings).orderBy(desc(closings.toDate)).limit(12);
  const from = await openFrom();
  const cap = (d: string) => (d > today ? today : d);
  const week = from ? cap(addDays(from, 6)) : today;
  const month = from ? cap(endOfMonth(from)) : today;
  const to = isDate(sp.to) && from && sp.to >= from ? cap(sp.to) : week;
  const period = from && from <= today ? await openPeriod(to) : null;
  // Average packing of the orders in those days, from what you typed per purchase.
  const packingIn = async (a: string, b: string) => {
    const [r] = await db.select({ v: sql<number>`coalesce(sum(${orders.kg} * ${orders.packingPerKg}) / nullif(sum(${orders.kg}), 0), 0)` }).from(orders).where(and(gte(orders.date, a), lte(orders.date, b)));
    return Number(r.v);
  };
  const packing = period ? await packingIn(period.from, period.to) : 0;
  const packed = new Map(await Promise.all(history.map(async (c) => [c.id, await packingIn(c.fromDate, c.toDate)] as const)));
  const trend = [...history].reverse().map((c) => ({ label: shortDate(c.toDate), ratio: Math.round(c.ratioPct), loss: Math.round(c.lossPct * 10) / 10 }));

  return (
    <div>
      <PageHeader title="Weekly closing" sub={from ? `Books are open since ${shortDate(from)}` : "Find your real cost by weighing what is left"} />
      {sp.locked && <div className="mb-4"><Notice>That entry is inside a closed week, so it is locked. Undo the last closing below to change it.</Notice></div>}
      {period ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">Close {shortDate(period.from)} to</span>
            <span className="pick">
            <ChipLink href={`/closing?to=${week}`} on={to === week}>{shortDate(week)} (week)</ChipLink>
            {month !== week && <ChipLink href={`/closing?to=${month}`} on={to === month}>{shortDate(month)} (month)</ChipLink>}
            </span>
            <form className="flex items-center gap-2">
              <input type="date" name="to" aria-label="Other closing date" defaultValue={to} min={period.from} max={today} className="inp !h-9 !w-40 !text-sm" />
              <button className={btnSmall}>Use date</button>
            </form>
          </div>
          <ClosingForm period={period} packing={packing} usualPrice={s.usualPrice} />
        </>
      ) : (
        <Empty>{from ? "Everything is closed up to today." : "Add a purchase and some peeling first. Then close the week here."}</Empty>
      )}

      {history.length > 0 && (
        <div className="mt-5 grid items-start gap-4 lg:gap-5 lg:grid-cols-3">
          <div className="card lg:col-span-2">
            <div className="mb-2 flex items-center justify-between ">
              <h2 className="text-[19px] font-bold leading-snug">Closed weeks</h2>
              <QuickAction action={undoClosing} confirm="Reopen the last closed week? Its orders go back to an estimated cost." className={btnSmall}>Undo last closing</QuickAction>
            </div>
            <div className="overflow-x-auto">
              <table className="tbl min-w-[560px]">
                <thead><tr><th>Dates</th><th className="r">Peeled</th><th className="r">Ratio</th><th className="r">Real loss</th><th className="r">Garlic/kg</th><th className="r">Labour/kg</th><th className="r">Cost/kg</th></tr></thead>
                <tbody>
                  {history.map((c) => (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap font-bold">{shortDate(c.fromDate)} – {shortDate(c.toDate)}</td>
                      <td className="r">{kg(c.peeledKg)}</td>
                      <td className="r">{c.ratioPct.toFixed(0)}%</td>
                      <td className="r">{c.lossPct.toFixed(1)}%</td>
                      <td className="r">{inr(c.garlicPerKg, 2)}</td>
                      <td className="r">{inr(c.labourPerKg, 2)}</td>
                      <td className="r font-bold">{inr(c.garlicPerKg + c.labourPerKg + (packed.get(c.id) ?? 0), 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <HideableChart id="ratio" title="Peeling ratio each closing (%)" enabled={s.showGraphs} summary={trend.map((t) => `${t.label}: ${t.ratio}%`).join(" · ")}>
              <MoneyBars data={trend} money={false} height={200} bars={[{ key: "ratio", name: "Peeling ratio %", color: "var(--color-c1)" }]} />
              <p className="mt-1 text-[14px] text-muted">If this drops, check the machine or that week&apos;s garlic.</p>
            </HideableChart>
          </div>
        </div>
      )}
    </div>
  );
}
