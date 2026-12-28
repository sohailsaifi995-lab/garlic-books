import Link from "next/link";
import type { Round } from "@/lib/cash";
import { shortDate } from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { PackingEntry } from "./packing-entry";
import { Empty, Sum } from "@/components/ui";

const SHOW = 4;
const under1 = (n: number) => Math.abs(n) < 0.5;

/** Each purchase: what you paid, what came back from that garlic, and what leaked in those days. */
export function Purchases({ rounds, other, putIn, cash, all, today }: { rounds: Round[]; other: number; putIn: number; cash: number; all: boolean; today: string }) {
  const shown = all ? rounds : rounds.slice(-SHOW);
  const before = putIn + rounds.slice(0, rounds.length - shown.length).reduce((a, r) => a + r.net, 0);
  return (
    <section className="mb-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-[22px] font-bold leading-snug">Purchase by purchase</h2>
        {rounds.length > SHOW && <Link href={all ? "/cash" : "/cash?all=1"} scroll={false} className="text-[15px] font-medium text-brand hover:underline">{all ? `Show last ${SHOW}` : `Show all ${rounds.length}`}</Link>}
        <p className="w-full text-[15px] text-muted">What you paid for each garlic, what came back from selling it, and what went out in between. The oldest garlic is sold first.</p>
      </div>
      {rounds.length === 0 ? (
        <div className="card"><Empty>No purchase yet. <Link href="/stock#buy" className="font-semibold text-brand underline">Add your first purchase</Link></Empty></div>
      ) : (
        <>
          <ol className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
            {shown.map((r) => <Purchase key={r.id} r={r} last={r.id === rounds[rounds.length - 1].id} today={today} />)}
          </ol>
          <div className="card mt-4 lg:mt-5">
            <h3 className="text-[19px] font-bold leading-snug">How this makes your cash remaining</h3>
            <Sum label={shown.length < rounds.length ? `You put in, and purchases 1 to ${rounds.length - shown.length}` : "You put in"} value={before} />
            {shown.map((r) => <Sum key={r.id} label={`Purchase ${r.no}, ${shortDate(r.date)}`} value={Math.abs(r.net)} sign={r.net < 0 ? "−" : "+"} bad={false} />)}
            {!under1(other) && <Sum label="Other" note="Advance payments, or garlic you had before the first purchase" value={Math.abs(other)} sign={other < 0 ? "−" : "+"} bad={false} />}
            <Sum total label="Cash remaining" value={cash} />
          </div>
        </>
      )}
    </section>
  );
}

function Purchase({ r, last, today }: { r: Round; last: boolean; today: string }) {
  const sold = r.leftKg < 0.5;
  const gain = r.back - r.paid;
  const leaked = r.expenses + r.takenOut;
  const share = r.paid > 0 ? (r.back / r.paid) * 100 : 0;
  return (
    <li className="card scroll-mt-20" id={`purchase-${r.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[19px] font-bold leading-snug">Purchase {r.no}</h3>
          <p className="text-[15px] text-muted">{shortDate(r.date)}{r.mandi && ` · ${r.mandi}`} · {kg(r.rawKg)} raw at {inr(r.rate)}</p>
        </div>
        <span className={`badge ${sold ? "good" : "warn"}`}>{sold ? "All sold" : `About ${kg(r.leftKg)} left`}</span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div><div className="text-[14px] text-muted">You paid</div><div className="text-[26px] font-bold leading-tight">{inr(r.paid)}</div></div>
        <div><div className="text-[14px] text-muted">Came back</div><div className="text-[26px] font-bold leading-tight">{inr(r.back)}</div></div>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line-soft" aria-hidden="true"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Math.max(0, share))}%` }} /></div>
      <p className="mt-2 text-[15px]">
        {gain >= 0 ? <>Your money is back, and <b className="text-gain">{inr(gain)} more</b>.</> : sold && gain + r.toCollect >= 0 ? <><b>{inr(-gain)}</b> still to come back. Customers owe you {inr(r.toCollect)} for it.</> : sold ? <>All sold, but <b className="text-loss">{inr(-gain)} less</b> came back than you paid.</> : <><b>{inr(-gain)}</b> still to come back.</>}
        {r.paid > 0 && <span className="text-muted"> Every ₹100 brought {inr(share)}.</span>}
      </p>

      <div className="mt-3 border-t border-line pt-1">
        <Sum label={`Collected for ${kg(r.soldKg)} sold`} value={r.collected} sign="+" />
        <PackingEntry id={r.id} no={r.no} perKg={r.packingPerKg} soldKg={r.soldKg} amount={r.packing} />
        <Sum label="Delivery" value={r.delivery} sign="−" />
        <Sum label="Labour paid" value={r.labour} sign="−" />
        <Sum label="Garlic paid" value={r.paid} sign="−" />
        <Sum label="Expenses in these days" note={<Link href={`/cash?from=${r.date}&to=${last ? today : r.to < r.date ? r.date : r.to}#dates`} className="font-medium text-brand hover:underline">{shortDate(r.date)} to {last ? "today" : shortDate(r.to < r.date ? r.date : r.to)}: see where it went</Link>} value={r.expenses} sign="−" />
        {r.takenOut > 0 && <Sum label="You took out" value={r.takenOut} sign="−" />}
        <Sum total label={r.net < 0 ? "Cash is down by" : "Cash is up by"} value={Math.abs(r.net)} bad={r.net < 0} />
      </div>
      {(leaked > 0 && gain > 0) || r.toCollect >= 1 || r.total - r.paid >= 1 ? (
        <p className="mt-2 text-[15px] text-muted">
          {leaked > 0 && gain > 0 && <>{leaked >= gain ? "Expenses and money taken out used up everything this garlic earned. " : `${inr((leaked / gain) * 100)} of every ₹100 it earned went to expenses and money taken out. `}</>}
          {r.toCollect >= 1 && !(sold && gain < 0 && gain + r.toCollect >= 0) && <>Customers still owe {inr(r.toCollect)} for this garlic. </>}
          {r.total - r.paid >= 1 && <>You still owe the mandi {inr(r.total - r.paid)}.</>}
        </p>
      ) : null}
    </li>
  );
}
