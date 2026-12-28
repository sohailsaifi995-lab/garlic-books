import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { peelBatches, purchases, stockAdjustments, workers } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { shortDate, todayIST } from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { currentCosts, stockLevels } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { ActionForm, QuickAction, SubmitButton } from "@/components/action-form";
import { PeelForm } from "@/components/peel-form";
import { Empty, PageHeader, Section, Stat } from "@/components/ui";
import { addPeelBatch, addStockAdjustment, deleteBatch, deletePurchase } from "../actions";
import { PurchaseForm } from "./purchase-form";

export default async function StockPage() {
  const user = await requireUser();
  const owner = user.role === "owner";
  const s = await getSettings();
  const stock = await stockLevels();
  const costs = await currentCosts(s);
  const db = await getDb();
  const buys = await db.select().from(purchases).orderBy(desc(purchases.date), desc(purchases.id)).limit(30);
  const batches = await db
    .select({ b: peelBatches, worker: workers.name })
    .from(peelBatches)
    .leftJoin(workers, eq(peelBatches.workerId, workers.id))
    .orderBy(desc(peelBatches.date), desc(peelBatches.id))
    .limit(10);
  const team = await db.select().from(workers).where(eq(workers.active, true));
  const adjustments = await db.select().from(stockAdjustments).orderBy(desc(stockAdjustments.date)).limit(5);
  const today = todayIST();
  const daysLeft = s.dailyKg > 0 ? Math.max(0, stock.peeled) / s.dailyKg : null;

  return (
    <div>
      <PageHeader title="Stock and peeling" sub="The oldest garlic is used first. New garlic's price starts only when the old garlic is finished." />
      <div className="figures">
        <Stat label="Peeled, ready to sell" value={kg(stock.peeled)} sub={costs.hasPurchase ? `Garlic + labour ${inr(costs.garlic + costs.labour, 2)} per kg` : "Add a purchase to see cost"} />
        <Stat label="Raw, not peeled yet" value={kg(stock.raw)} sub={`≈ ${kg(stock.raw * (1 - costs.lossPct / 100))} after peeling`} />
        <Stat
          label="Peeled stock lasts"
          value={daysLeft === null ? "—" : `${Math.floor(daysLeft)} day${Math.floor(daysLeft) === 1 ? "" : "s"}`}
          valueClass={daysLeft !== null && daysLeft < 3 ? "text-warn" : ""}
          sub={`At ${s.dailyKg} kg a day (change in Settings)`}
        />
        <Stat label="Real loss (skin, waste)" value={`${costs.lossPct.toFixed(1)}%`} sub={`Peeling ratio ${costs.ratioPct.toFixed(0)}% · ${costs.closedTo ? "from last closing" : "until first closing"}`} />
      </div>

      {owner && costs.hasPurchase && costs.lots[0]?.kg > 0.01 && (
        <div className="mb-5">
          <Section title="Garlic you have, in the order it will be used" note="Raw garlic is shown as the peeled kg it should give. Orders already written keep the cost they had.">
            <div className="overflow-x-auto">
              <table className="tbl min-w-[460px]">
                <thead><tr><th>Bought</th><th>Used</th><th className="r">Peeled kg left</th><th className="r">Garlic cost per kg</th><th className="r">Money in it</th></tr></thead>
                <tbody>
                  {costs.lots.map((l, i) => (
                    <tr key={i} className={i === 0 ? "font-semibold" : ""}>
                      <td>{l.label}</td>
                      <td>{i === 0 ? "Using now" : i === 1 ? "Next" : "Later"}</td>
                      <td className="r">{kg(l.kg)}</td>
                      <td className="r">{inr(l.value / l.kg, 2)}</td>
                      <td className="r">{inr(l.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}

      <PurchaseForm
        today={today}
        taxPct={s.mandiTaxPct}
        transportPerKg={s.transportPerKg}
        lossPct={Math.round(costs.lossPct * 10) / 10}
        usualPrice={s.usualPrice}
        extraPerKg={costs.packing + costs.labour}
      />

      <div className="mt-5 grid items-start gap-4 lg:gap-5 lg:grid-cols-5">
        <div className="card lg:col-span-3">
          <h2 className="mb-2 text-[19px] font-bold leading-snug">Purchases</h2>
          {buys.length === 0 ? (
            <div className="pb-4"><Empty>No purchases yet. Add your first one above.</Empty></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl min-w-[640px]">
                <thead>
                  <tr><th>Date</th><th>Mandi</th><th className="r">Raw kg</th><th className="r">Rate</th><th className="r">Total</th><th className="r">Expected cost/kg</th><th>Paid</th>{owner && <th />}</tr>
                </thead>
                <tbody>
                  {buys.map((p) => (
                    <tr key={p.id}>
                      <td>{shortDate(p.date)}</td>
                      <td>{p.mandi || "—"}</td>
                      <td className="r">{p.rawKg}</td>
                      <td className="r">{inr(p.rate)}</td>
                      <td className="r">{inr(p.total)}</td>
                      <td className="r font-semibold">{inr(p.peeledCostPerKg, 2)}</td>
                      <td className={p.amountPaid < p.total ? "font-semibold text-warn" : ""}>{p.amountPaid < p.total ? `Owe ${inr(p.total - p.amountPaid)}` : "Yes"}</td>
                      {owner && (
                        <td className="r"><QuickAction action={deletePurchase} hidden={{ id: p.id }} confirm="Delete this purchase? Stock will go down." className="text-[14px] text-muted underline">Delete</QuickAction></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4 lg:gap-5 lg:col-span-2">
          <div className="card" id="peel">
            <h2 className="text-[19px] font-bold leading-snug">Peeling</h2>
            <p className="mb-3 mt-1 text-sm text-muted">Write what you gave, what came out peeled, and what came back unpeeled.</p>
            <PeelForm action={addPeelBatch} team={team} today={today} rate={s.labourPerKg} />
            {batches.length > 0 && (
              <div className="mt-4">
                <div className="mb-1 text-[14px] font-semibold text-muted">Last batches</div>
                {batches.map(({ b, worker }) => (
                  <div key={b.id} className="flex items-center justify-between border-t border-line-soft py-2 text-sm">
                    <span>{shortDate(b.date)} · {worker ?? "—"}</span>
                    <span className="flex items-center gap-3">
                      {b.rawKg} → {b.peeledKg} kg <span className="text-muted">({b.returnedKg} back)</span> <b>{Math.round((b.peeledKg / b.rawKg) * 100)}%</b>
                      {owner && <QuickAction action={deleteBatch} hidden={{ id: b.id }} confirm="Delete this batch?" className="text-[14px] text-muted underline">Delete</QuickAction>}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          {owner && (
            <div className="card">
              <h2 className="text-[19px] font-bold leading-snug">Correct stock</h2>
              <p className="mb-3 mt-1 text-sm text-muted">For your opening stock, or when the real count is different. Use minus to remove (like −3).</p>
              <ActionForm action={addStockAdjustment} className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="a-kind" className="mb-1 block text-[14px] font-medium text-ink-2">Which stock</label>
                    <select id="a-kind" name="kind" className="inp"><option value="peeled">Peeled</option><option value="raw">Raw</option></select>
                  </div>
                  <div>
                    <label htmlFor="a-kg" className="mb-1 block text-[14px] font-medium text-ink-2">Kg (+ or −)</label>
                    <input id="a-kg" name="kg" type="number" step="0.01" inputMode="decimal" className="inp" required />
                  </div>
                </div>
                <input name="note" aria-label="Reason" placeholder="Reason (e.g. opening stock, spoiled)" className="inp" />
                <SubmitButton>Save correction</SubmitButton>
              </ActionForm>
              {adjustments.length > 0 && (
                <div className="mt-3 text-[14px] text-muted">
                  {adjustments.map((a) => (
                    <div key={a.id}>{shortDate(a.date)} · {a.kind} {a.kg > 0 ? "+" : ""}{a.kg} kg {a.note && `· ${a.note}`}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
