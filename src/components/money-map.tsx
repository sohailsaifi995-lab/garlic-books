import Link from "next/link";
import type { moneyNow } from "@/lib/cash";
import { Section, Sum } from "./ui";

/** Shows where the owner's money is sitting today. */
export function MoneyMap({ m, cashLink }: { m: Awaited<ReturnType<typeof moneyNow>>; cashLink?: boolean }) {
  const have = [
    { label: "Cash remaining", v: m.cash, color: "var(--color-c2)" },
    { label: "Garlic in stock", v: m.stock, color: "var(--color-c1)" },
    { label: "Customers owe you", v: m.owedToYou, color: "var(--color-c5)" },
  ];
  const total = have.reduce((a, x) => a + Math.max(0, x.v), 0);
  return (
    <Section title="Where your money is today" right={cashLink && <Link href="/cash" className="text-[15px] font-medium text-brand hover:underline">Cash flow and investments</Link>}>
      <div className="grid gap-x-12 gap-y-6 lg:grid-cols-2">
        <div>
          {total > 0 && (
            <div className="mb-3 mt-2 flex h-9 gap-0.5 overflow-hidden rounded-lg" aria-hidden="true">
              {have.filter((x) => x.v > 0).map((x) => <div key={x.label} style={{ width: `${(x.v / total) * 100}%`, background: x.color }} />)}
            </div>
          )}
          {have.map((x) => (
            <Sum key={x.label} label={<span className="flex items-center gap-2"><i className="h-3 w-3 rounded-[3px]" style={{ background: x.color }} />{x.label}</span>} value={x.v} />
          ))}
          <Sum label="You owe" note="Mandi bills and wages not paid yet" value={m.youOwe} sign="−" bad={false} />
          <Sum total label="Business is worth" value={m.worth} />
        </div>
        <div>
          <Sum label="You put in" value={m.putIn} />
          <Sum label="You took out" value={m.takenOut} sign="−" />
          <Sum label="Your money still inside" value={m.invested} bad={false} />
          <Sum total label={m.grown < 0 ? "Lost since you started" : "Grown since you started"} value={m.grown} />
          <p className="mt-3 text-[15px] text-muted">
            {m.putIn === 0 ? "Add the money you invested to see how much the business has grown." : m.grown < 0 ? "The business has less than you put in." : "This growth is profit the business still holds, as cash, garlic or money to collect."}
          </p>
        </div>
      </div>
    </Section>
  );
}
