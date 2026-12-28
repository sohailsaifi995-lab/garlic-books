import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { orderTotals } from "@/lib/calc";
import { agoText, endOfMonth, monthLabel, startOfMonth, todayIST } from "@/lib/dates";
import { inr, kg, prettyPhone } from "@/lib/format";
import { FREQ_LABEL, customerStats, ordersBetween, type Freq } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { HideableChart } from "@/components/charts";
import { ChipLink, Empty, PageHeader, TypeTag } from "@/components/ui";

const COLORS = ["var(--color-c1)", "var(--color-c2)", "var(--color-c3)", "var(--color-c5)", "var(--color-c4)", "var(--color-c6)"];

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ t?: string; f?: string; q?: string }> }) {
  const user = await requireUser();
  const owner = user.role === "owner";
  const sp = await searchParams;
  const t = sp.t ?? "all";
  const f = (sp.f ?? "any") as Freq | "any";
  const q = (sp.q ?? "").trim().toLowerCase();
  const s = await getSettings();
  const today = todayIST();
  const stats = await customerStats();
  const monthOrders = await ordersBetween(startOfMonth(today), endOfMonth(today));

  const types = [...new Set([...s.customerTypes, ...stats.map((c) => c.type)])];
  const byType = types.map((type) => {
    const os = monthOrders.filter((o) => o.customer.type === type);
    const cs = stats.filter((c) => c.type === type);
    const gaps = cs.map((c) => c.avgGap).filter((x): x is number => x !== null);
    return {
      type,
      count: cs.length,
      sales: os.reduce((a, o) => a + orderTotals(o).sale, 0),
      kg: os.reduce((a, o) => a + o.kg, 0),
      every: gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null,
    };
  });
  const totalSales = byType.reduce((a, x) => a + x.sales, 0);

  const list = stats
    .filter((c) => (t === "all" || c.type === t) && (f === "any" || c.freq === f))
    .filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q.replace(/\D/g, "") || "~"))
    .sort((a, b) => (b.lastDate ?? "").localeCompare(a.lastDate ?? ""));

  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ t, f, ...(q ? { q } : {}), ...patch });
    return `/customers?${p.toString()}`;
  };

  const status = (c: (typeof stats)[number]) => {
    if (c.freq === "quiet") return { text: `${c.daysSinceLast} days ago · call them`, cls: "text-loss" };
    if (c.lateDays > 0) return { text: `${agoText(c.daysSinceLast ?? 0)} · ${c.lateDays} day${c.lateDays > 1 ? "s" : ""} late`, cls: "text-warn" };
    if (c.lastDate) return { text: agoText(c.daysSinceLast ?? 0), cls: "text-gain" };
    return { text: "No orders yet", cls: "text-muted" };
  };

  return (
    <div>
      <PageHeader
        title="Customers"
        sub={`${stats.length} customers · ${types.map((x) => `${byType.find((b) => b.type === x)?.count ?? 0} ${x.toLowerCase()}`).join(" · ")}`}
        right={
          <form action="/customers" className="flex w-full sm:w-auto">
            <input type="hidden" name="t" value={t} />
            <input type="hidden" name="f" value={f} />
            <input name="q" defaultValue={q} placeholder="Search name or phone" aria-label="Search customers" className="inp sm:!w-72" />
          </form>
        }
      />

      <div className="mb-4">
        <HideableChart
          id="customers-types"
          title={`Who buys from you · ${monthLabel(today)}`}
          enabled={s.showGraphs}
          summary={byType.map((b) => `${b.type}s ${inr(b.sales)}`).join(" · ")}
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {byType.map((b, i) => (
              <div key={b.type} className="rounded-xl bg-ground p-3.5">
                <div className="flex justify-between"><b>{b.type}s</b><span className="text-[14px] text-muted">{b.count} customers</span></div>
                <div className="my-1 text-2xl font-bold">{inr(b.sales)}</div>
                <div className="text-[14px] text-muted">{kg(b.kg)}{b.every ? ` · orders every ${b.every} days` : ""}</div>
                <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-line">
                  <div className="h-full" style={{ width: `${totalSales ? (b.sales / totalSales) * 100 : 0}%`, background: COLORS[i % COLORS.length] }} />
                </div>
                <div className="mt-1 text-[14px] text-muted">{totalSales ? Math.round((b.sales / totalSales) * 100) : 0}% of sales</div>
              </div>
            ))}
          </div>
        </HideableChart>
      </div>

      <div className="mb-3"><div className="pick">
        <ChipLink href={qs({ t: "all" })} on={t === "all"}>All types</ChipLink>
        {types.map((x) => (
          <ChipLink key={x} href={qs({ t: x })} on={t === x}>{x}s</ChipLink>
        ))}
      </div></div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-[14px] text-muted">Orders:</span>
        <div className="pick">
        <ChipLink href={qs({ f: "any" })} on={f === "any"}>Any</ChipLink>
        {(["weekly", "2weeks", "monthly", "quiet", "new"] as Freq[]).map((x) => (
          <ChipLink key={x} href={qs({ f: x })} on={f === x}>{FREQ_LABEL[x]}</ChipLink>
        ))}
        </div>
      </div>

      {list.length === 0 ? (
        <Empty>{stats.length === 0 ? "No customers yet. They are added by themselves when you make an order." : "No customers match these filters."}</Empty>
      ) : (
        <>
          <div className="card hidden overflow-x-auto lg:block">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Orders every</th>
                  <th>Last order</th>
                  <th className="r">Orders</th>
                  <th className="r">Total sales</th>
                  {owner && <th className="r">Your profit</th>}
                  {owner && <th className="r">Owes you</th>}
                </tr>
              </thead>
              <tbody>
                {list.map((c) => {
                  const st = status(c);
                  return (
                    <tr key={c.id} className="hover:bg-ground">
                      <td>
                        <Link href={`/customers/${c.id}`} className="font-bold hover:underline">{c.name}</Link>
                        <div className="text-[14px] text-muted">{prettyPhone(c.phone)}</div>
                      </td>
                      <td>{c.type}</td>
                      <td>{c.avgGap ? `${c.avgGap} days` : "—"}</td>
                      <td className={`font-semibold ${st.cls}`}>{st.text}</td>
                      <td className="r">{c.orderCount}</td>
                      <td className="r">{inr(c.sales)}</td>
                      {owner && <td className={`r font-semibold ${c.profit < 0 ? "text-loss" : "text-gain"}`}>{inr(c.profit)}</td>}
                      {owner && <td className={`r ${c.owes > 0 ? "font-semibold text-warn" : "text-muted"}`}>{c.owes > 0 ? inr(c.owes) : "—"}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-2.5 lg:hidden">
            {list.map((c) => {
              const st = status(c);
              return (
                <Link key={c.id} href={`/customers/${c.id}`} className="card flex flex-col gap-1.5 !p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold">{c.name}</div>
                      <div className="text-[14px] text-muted">{prettyPhone(c.phone)}</div>
                    </div>
                    <TypeTag>{c.type}</TypeTag>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{c.avgGap ? <>Orders every <b>{c.avgGap} days</b></> : `${c.orderCount} order${c.orderCount === 1 ? "" : "s"}`}</span>
                    <span>Total <b>{inr(c.sales)}</b></span>
                  </div>
                  <div className={`text-[14px] font-semibold ${st.cls}`}>{st.text}</div>
                </Link>
              );
            })}
          </div>
          <p className="mt-2 text-[14px] text-muted">Showing {list.length} of {stats.length}</p>
        </>
      )}
    </div>
  );
}
