import type { OutRow } from "@/lib/cash";
import { longDay } from "@/lib/dates";
import { inr } from "@/lib/format";
import { Empty, Section } from "@/components/ui";

/** Where the cash went, biggest first, then every payment day by day. */
export function CashOut({ rows, collected }: { rows: OutRow[]; collected: number }) {
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const groups = new Map<string, number>();
  for (const r of rows) {
    const key = r.kind === "Expenses" ? r.label : r.kind;
    groups.set(key, (groups.get(key) ?? 0) + r.amount);
  }
  const garlic = groups.get("Garlic") ?? 0;
  const rest = [...groups].filter(([k]) => k !== "Garlic").sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ...rest.map(([, v]) => v));
  const days = [...new Set(rows.map((r) => r.date))].reverse();
  return (
    <Section title="Where the cash went out" className="lg:col-span-3">
      {rows.length === 0 ? (
        <Empty>No money went out on these dates.</Empty>
      ) : (
        <>
          <p className="text-[15px] text-muted">
            {inr(total)} went out. {garlic > 0 && `${inr(garlic)} bought garlic, which sells and comes back. `}
            {rest.length > 0 && <>The other <b className="text-ink">{inr(total - garlic)}</b> went on running the business{collected > 0 && `: ${inr(((total - garlic) / collected) * 100)} from every ₹100 you collected`}.</>}
          </p>
          {rest.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2.5">
              {rest.map(([k, v]) => (
                <li key={k}>
                  <div className="flex justify-between gap-3"><span>{k}</span><b>{inr(v)}</b></div>
                  <div className="mt-1 h-2 rounded-full bg-line-soft" aria-hidden="true"><div className="h-full rounded-full bg-accent" style={{ width: `${(Math.max(0, v) / top) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
          <h3 className="mt-6 border-b border-line pb-2 text-[17px] font-bold">Day by day</h3>
          <ul className="max-h-[560px] overflow-y-auto pr-1" tabIndex={0} aria-label="Payments day by day">
            {days.map((d) => {
              const day = rows.filter((r) => r.date === d);
              return (
                <li key={d} className="border-b border-line-soft py-3 last:border-0">
                  <div className="flex justify-between gap-3 font-bold"><span>{longDay(d)}</span><span>{inr(day.reduce((a, r) => a + r.amount, 0))}</span></div>
                  {day.map((r, i) => (
                    <div key={i} className="mt-1.5 flex justify-between gap-4 text-[15px]">
                      <span className="min-w-0">{r.label}{r.note && <span className="block text-[14px] leading-snug text-muted">{r.note}</span>}</span>
                      <span className="whitespace-nowrap">{inr(r.amount)}</span>
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Section>
  );
}
