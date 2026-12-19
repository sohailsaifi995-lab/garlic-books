import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { peelBatches, purchases, stockAdjustments, workers } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { shortDate, todayIST } from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { currentCosts, stockLevels } from "@/lib/queries";
import { getSettings, packingCost } from "@/lib/settings";
import { ActionForm, QuickAction, SubmitButton } from "@/components/action-form";
import { Empty, PageHeader, Stat } from "@/components/ui";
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
  const wastage = stock.realWastage ?? s.wastagePct;
  const daysLeft = s.dailyKg > 0 ? Math.max(0, stock.peeled) / s.dailyKg : null;

  return (
    <div>
      <PageHeader title="Stock" sub="What you have and what you paid" />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Stat tone="green" label="Peeled, ready to sell" value={kg(stock.peeled)} sub={costs.hasPurchase ? `Cost ${inr(costs.garlic, 2)} per kg` : "Add a purchase to see cost"} />
        <Stat label="Raw, not peeled" value={kg(stock.raw)} sub={`≈ ${kg(stock.raw * (1 - wastage / 100))} after peeling`} />
        <Stat
          label="Peeled stock lasts"
          value={daysLeft === null ? "—" : `${Math.floor(daysLeft)} day${Math.floor(daysLeft) === 1 ? "" : "s"}`}
          valueClass={daysLeft !== null && daysLeft < 3 ? "text-warn" : ""}
          sub={`At ${s.dailyKg} kg a day (change in Settings)`}
        />
        <Stat label="Your real wastage" value={stock.realWastage === null ? "—" : `${stock.realWastage.toFixed(1)}%`} sub={stock.batchesCounted ? `Average of last ${stock.batchesCounted} batches` : `Using your setting: ${s.wastagePct}%`} />
      </div>

      <PurchaseForm
        today={today}
        taxPct={s.mandiTaxPct}
        transportPerKg={s.transportPerKg}
        wastagePct={Math.round(wastage)}
        usualPrice={s.usualPrice}
        extraPerKg={packingCost(s) + s.labourPerKg}
        realWastage={stock.realWastage}
      />

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-5">
        <div className="card !px-0 !pb-1 lg:col-span-3">
          <h2 className="mb-2 px-[18px] text-[17px] font-bold">Purchases</h2>
          {buys.length === 0 ? (
            <div className="px-[18px] pb-4"><Empty>No purchases yet. Add your first one above.</Empty></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl min-w-[640px]">
                <thead>
                  <tr><th>Date</th><th>Mandi</th><th className="r">Raw kg</th><th className="r">Rate</th><th className="r">Total</th><th className="r">Peeled cost/kg</th><th>Paid</th>{owner && <th />}</tr>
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
                        <td className="r"><QuickAction action={deletePurchase} hidden={{ id: p.id }} confirm="Delete this purchase? Stock will go down." className="text-[13px] text-muted underline">Delete</QuickAction></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4 lg:col-span-2">
          <div className="card" id="peel">
            <h2 className="text-[17px] font-bold">Peel a batch</h2>
            <p className="mb-3 mt-1 text-sm text-muted">Move raw to peeled. Write what you really got so the app learns your true wastage.</p>
            <ActionForm action={addPeelBatch} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="b-raw" className="mb-1.5 block text-[13px] font-medium text-muted">Raw used (kg)</label>
                  <input id="b-raw" name="rawKg" type="number" step="0.01" min="0" inputMode="decimal" className="inp" required />
                </div>
                <div>
                  <label htmlFor="b-peeled" className="mb-1.5 block text-[13px] font-medium text-muted">Peeled got (kg)</label>
                  <input id="b-peeled" name="peeledKg" type="number" step="0.01" min="0" inputMode="decimal" className="inp" required />
                </div>
                <div>
                  <label htmlFor="b-worker" className="mb-1.5 block text-[13px] font-medium text-muted">Who peeled</label>
                  <select id="b-worker" name="workerId" className="inp">
                    <option value="">Not saying</option>
                    {team.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="b-date" className="mb-1.5 block text-[13px] font-medium text-muted">Date</label>
                  <input id="b-date" name="date" type="date" className="inp" defaultValue={today} />
                </div>
              </div>
              <SubmitButton>Save batch</SubmitButton>
            </ActionForm>
            {batches.length > 0 && (
              <div className="mt-4">
                <div className="mb-1 text-[13px] font-semibold text-muted">Last batches</div>
                {batches.map(({ b, worker }) => (
                  <div key={b.id} className="flex items-center justify-between border-t border-line-soft py-2 text-sm">
                    <span>{shortDate(b.date)} · {worker ?? "—"}</span>
                    <span className="flex items-center gap-3">
                      {b.rawKg} → {b.peeledKg} kg <b>{Math.round((1 - b.peeledKg / b.rawKg) * 100)}%</b>
                      {owner && <QuickAction action={deleteBatch} hidden={{ id: b.id }} confirm="Delete this batch?" className="text-[12px] text-muted underline">Delete</QuickAction>}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          {owner && (
            <div className="card">
              <h2 className="text-[17px] font-bold">Correct stock</h2>
              <p className="mb-3 mt-1 text-sm text-muted">For your opening stock, or when the real count is different. Use minus to remove (like −3).</p>
              <ActionForm action={addStockAdjustment} className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="a-kind" className="mb-1.5 block text-[13px] font-medium text-muted">Which stock</label>
                    <select id="a-kind" name="kind" className="inp"><option value="peeled">Peeled</option><option value="raw">Raw</option></select>
                  </div>
                  <div>
                    <label htmlFor="a-kg" className="mb-1.5 block text-[13px] font-medium text-muted">Kg (+ or −)</label>
                    <input id="a-kg" name="kg" type="number" step="0.01" inputMode="decimal" className="inp" required />
                  </div>
                </div>
                <input name="note" aria-label="Reason" placeholder="Reason (e.g. opening stock, spoiled)" className="inp" />
                <SubmitButton>Save correction</SubmitButton>
              </ActionForm>
              {adjustments.length > 0 && (
                <div className="mt-3 text-[13px] text-muted">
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
