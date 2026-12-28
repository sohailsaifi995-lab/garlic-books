import { and, desc, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { mandiRates, purchases } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { maxMandiRate, peeledCostPerKg, rawCostPerKg } from "@/lib/calc";
import { addDays, endOfMonth, shortDate, startOfMonth, todayIST } from "@/lib/dates";
import { inr } from "@/lib/format";
import { currentCosts } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { ActionForm, QuickAction, SubmitButton } from "@/components/action-form";
import { HideableChart, MoneyBars } from "@/components/charts";
import { Empty, PageHeader, Stat } from "@/components/ui";
import { addMandiRate, deleteMandiRate } from "../actions";

export default async function MandiPage() {
  await requireOwner();
  const s = await getSettings();
  const today = todayIST();
  const costs = await currentCosts(s);
  const db = await getDb();
  const rates = await db.select().from(mandiRates).where(gte(mandiRates.date, addDays(today, -60))).orderBy(desc(mandiRates.date), desc(mandiRates.id));
  const monthBuys = await db
    .select()
    .from(purchases)
    .where(and(gte(purchases.date, startOfMonth(today)), lte(purchases.date, endOfMonth(today))));

  // Purchases also count as rate entries for their mandi.
  const all = [
    ...rates.map((r) => ({ id: r.id, date: r.date, mandi: r.mandi, rate: r.rate, transport: r.transportPerKg, bought: false, manual: true })),
    ...monthBuys.filter((p) => p.mandi).map((p) => ({ id: -p.id, date: p.date, mandi: p.mandi, rate: p.rate, transport: p.transportPerKg, bought: true, manual: false })),
  ];
  const counts = new Map<string, number>();
  for (const r of all) counts.set(r.mandi, (counts.get(r.mandi) ?? 0) + 1);
  const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const mainRows = all.filter((r) => r.mandi === main && r.date >= addDays(today, -30));
  const byDate = new Map<string, { rate: number; bought: boolean }>();
  for (const r of mainRows) {
    const ex = byDate.get(r.date);
    byDate.set(r.date, { rate: ex && ex.bought ? ex.rate : r.rate, bought: (ex?.bought ?? false) || r.bought });
  }
  const series = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => ({ label: shortDate(d), rate: v.rate }));

  const latestPerMandi = new Map<string, (typeof all)[number]>();
  for (const r of [...all].sort((a, b) => b.date.localeCompare(a.date))) if (!latestPerMandi.has(r.mandi)) latestPerMandi.set(r.mandi, r);
  const compare = [...latestPerMandi.values()]
    .map((r) => {
      const transport = r.transport || s.transportPerKg;
      const peeled = peeledCostPerKg(rawCostPerKg(r.rate, s.mandiTaxPct, transport), costs.lossPct);
      return { ...r, transport, peeled };
    })
    .sort((a, b) => a.peeled - b.peeled);

  const monthRates = all.filter((r) => r.date >= startOfMonth(today));
  const lowest = monthRates.length ? monthRates.reduce((a, b) => (b.rate < a.rate ? b : a)) : null;
  const buyKg = monthBuys.reduce((a, p) => a + p.rawKg, 0);
  const avgBuy = buyKg ? monthBuys.reduce((a, p) => a + p.rate * p.rawKg, 0) / buyKg : null;
  const limit = maxMandiRate({
    sellPrice: s.usualPrice,
    marginPct: s.targetMarginPct,
    extraPerKg: costs.packing + costs.labour,
    wastagePct: costs.lossPct,
    transportPerKg: s.transportPerKg,
    taxPct: s.mandiTaxPct,
  });
  const latestMain = compare.find((c) => c.mandi === main);

  return (
    <div>
      <PageHeader title="Mandi rates" sub="Note the rate each time you go or call. Over time you see when garlic is cheap." />
      <div className="figures">
        <Stat label={latestMain ? `Latest · ${latestMain.mandi}` : "Latest rate"} value={latestMain ? `${inr(latestMain.rate)}/kg` : "—"} sub={latestMain ? shortDate(latestMain.date) : "No rates yet"} />
        <Stat label="Lowest this month" value={lowest ? `${inr(lowest.rate)}/kg` : "—"} valueClass="text-gain" sub={lowest ? `${shortDate(lowest.date)} · ${lowest.mandi}` : " "} />
        <Stat label="Your average buy" value={avgBuy ? `${inr(avgBuy)}/kg` : "—"} sub={`${Math.round(buyKg)} kg this month`} />
        <Stat label={`Highest you can pay for ${s.targetMarginPct}%`} value={limit > 0 ? `${inr(limit, 2)}/kg` : "—"} sub={`At ${inr(s.usualPrice)} selling price`} />
      </div>

      <div className="grid items-start gap-4 lg:gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <HideableChart
            id="mandi-rates"
            title={main ? `${main} rate, last 30 days` : "Mandi rate, last 30 days"}
            enabled={s.showGraphs}
            summary={series.length ? series.map((x) => `${x.label} ${inr(x.rate)}`).join(" · ") : "No rates yet."}
          >
            {series.length ? (
              <MoneyBars data={series} bars={[{ key: "rate", name: "Rate", color: "var(--color-c5)" }]} refLine={limit > 0 ? { y: Math.round(limit * 100) / 100, label: `Your limit ${inr(limit)}` } : undefined} />
            ) : (
              <Empty>Save a few rates and the graph appears here.</Empty>
            )}
          </HideableChart>
        </div>
        <div className="flex flex-col gap-4 lg:gap-5 lg:col-span-2">
          <div className="card">
            <h2 className="mb-3 text-[19px] font-bold leading-snug">Note today&apos;s rate</h2>
            <ActionForm action={addMandiRate} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="m-mandi" className="mb-1 block text-[14px] font-medium text-ink-2">Mandi</label>
                  <input id="m-mandi" name="mandi" className="inp" list="mandis" defaultValue={main ?? ""} required />
                  <datalist id="mandis">{[...counts.keys()].map((m) => <option key={m} value={m} />)}</datalist>
                </div>
                <div>
                  <label htmlFor="m-rate" className="mb-1 block text-[14px] font-medium text-ink-2">Rate (₹/kg)</label>
                  <input id="m-rate" name="rate" type="number" step="0.01" min="0" inputMode="decimal" className="inp" required />
                </div>
                <div>
                  <label htmlFor="m-tr" className="mb-1 block text-[14px] font-medium text-ink-2">Transport (₹/kg)</label>
                  <input id="m-tr" name="transportPerKg" type="number" step="0.01" min="0" inputMode="decimal" className="inp" defaultValue={s.transportPerKg} />
                </div>
                <div>
                  <label htmlFor="m-date" className="mb-1 block text-[14px] font-medium text-ink-2">Date</label>
                  <input id="m-date" name="date" type="date" className="inp" defaultValue={today} />
                </div>
              </div>
              <SubmitButton>Save rate</SubmitButton>
            </ActionForm>
          </div>
          <div className="card">
            <h2 className="text-[19px] font-bold leading-snug">Which mandi is cheaper?</h2>
            <p className="mb-2 text-[14px] text-muted">Real cost of 1 kg peeled, with {s.mandiTaxPct}% tax, transport and {costs.lossPct.toFixed(1)}% real loss</p>
            {compare.length === 0 ? (
              <p className="pb-4 text-sm text-muted">Add rates from two or more mandis to compare.</p>
            ) : (
              <table className="tbl">
                <thead><tr><th>Mandi</th><th className="r">Rate</th><th className="r">Transport</th><th className="r">Peeled cost</th></tr></thead>
                <tbody>
                  {compare.map((c, i) => (
                    <tr key={c.mandi}>
                      <td className="font-bold">{c.mandi}<div className="text-[12px] font-normal text-muted">{shortDate(c.date)}</div></td>
                      <td className="r">{inr(c.rate)}</td>
                      <td className="r">{inr(c.transport)}</td>
                      <td className={`r font-bold ${i === 0 && compare.length > 1 ? "text-gain" : ""}`}>{inr(c.peeled, 2)}{i === 0 && compare.length > 1 ? " · best" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {rates.length > 0 && (
        <div className="card mt-4">
          <h2 className="mb-2 text-[19px] font-bold leading-snug">Rates you noted</h2>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Mandi</th><th className="r">Rate</th><th className="r">Transport</th><th /></tr></thead>
              <tbody>
                {rates.slice(0, 20).map((r) => (
                  <tr key={r.id}>
                    <td>{shortDate(r.date)}</td>
                    <td>{r.mandi}</td>
                    <td className="r">{inr(r.rate)}</td>
                    <td className="r">{inr(r.transportPerKg)}</td>
                    <td className="r"><QuickAction action={deleteMandiRate} hidden={{ id: r.id }} className="text-[14px] text-muted underline">Delete</QuickAction></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
