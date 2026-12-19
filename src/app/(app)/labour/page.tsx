import Link from "next/link";
import { and, asc, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { peelBatches, workers } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { addDays, isDate, shortDate, startOfWeek, todayIST } from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { ActionForm, QuickAction, SubmitButton } from "@/components/action-form";
import { Empty, PageHeader, Stat, btnSmall } from "@/components/ui";
import { addPeelBatch, addWorker, markWorkerPaid, setWorkerActive } from "../actions";

export default async function LabourPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const user = await requireUser();
  const owner = user.role === "owner";
  const sp = await searchParams;
  const today = todayIST();
  const from = isDate(sp.w) ? startOfWeek(sp.w) : startOfWeek(today);
  const to = addDays(from, 6);
  const s = await getSettings();
  const db = await getDb();
  const team = await db.select().from(workers).orderBy(asc(workers.name));
  const batches = await db.select().from(peelBatches).where(and(gte(peelBatches.date, from), lte(peelBatches.date, to)));

  const rows = team
    .map((w) => {
      const bs = batches.filter((b) => b.workerId === w.id);
      const raw = bs.reduce((a, b) => a + b.rawKg, 0);
      const peeled = bs.reduce((a, b) => a + b.peeledKg, 0);
      const pay = bs.reduce((a, b) => a + b.peeledKg * b.labourRate, 0);
      const unpaid = bs.filter((b) => !b.paid).reduce((a, b) => a + b.peeledKg * b.labourRate, 0);
      return { w, raw, peeled, pay, unpaid, wastage: raw ? (1 - peeled / raw) * 100 : null, n: bs.length };
    })
    .filter((r) => r.w.active || r.n > 0);
  const noName = batches.filter((b) => !b.workerId);
  const totRaw = batches.reduce((a, b) => a + b.rawKg, 0);
  const totPeeled = batches.reduce((a, b) => a + b.peeledKg, 0);
  const totPay = rows.reduce((a, r) => a + r.pay, 0);
  const totUnpaid = rows.reduce((a, r) => a + r.unpaid, 0);
  const teamWastage = totRaw ? (1 - totPeeled / totRaw) * 100 : null;
  const days = Math.max(1, Math.min(7, (today >= to ? 7 : Math.round((Date.parse(today) - Date.parse(from)) / 86400000) + 1)));
  const worst = rows.filter((r) => r.wastage !== null && r.raw >= 20).sort((a, b) => (b.wastage ?? 0) - (a.wastage ?? 0))[0];
  const showWorst = worst && teamWastage !== null && (worst.wastage ?? 0) - teamWastage >= 2;

  return (
    <div>
      <PageHeader
        title="Labour"
        sub={`Who peeled how much, and what you owe them · ${shortDate(from)} – ${shortDate(to)}`}
        right={
          <div className="flex items-center gap-2">
            <Link href={`/labour?w=${addDays(from, -7)}`} className={btnSmall} aria-label="Previous week">‹ Week</Link>
            <Link href={`/labour?w=${addDays(from, 7)}`} className={btnSmall} aria-label="Next week">Week ›</Link>
          </div>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Stat label="Peeled this week" value={kg(totPeeled)} sub={`From ${kg(totRaw)} raw`} />
        <Stat tone="green" label="Pay still due" value={inr(totUnpaid)} sub={`${inr(s.labourPerKg)} per peeled kg · week total ${inr(totPay)}`} />
        <Stat label="Team wastage" value={teamWastage === null ? "—" : `${teamWastage.toFixed(1)}%`} sub={`Your plan: ${s.wastagePct}%`} />
        <Stat label="Peeled per day" value={kg(totPeeled / days)} sub={`${rows.filter((r) => r.n > 0).length} workers`} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="card !px-0 !pb-1 lg:col-span-2">
          <h2 className="mb-2 px-[18px] text-[17px] font-bold">This week by worker</h2>
          {rows.length === 0 ? (
            <div className="px-[18px] pb-4"><Empty>Add your workers on the right, then save their work each day.</Empty></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl min-w-[600px]">
                <thead><tr><th>Worker</th><th className="r">Raw given</th><th className="r">Peeled got</th><th className="r">Wastage</th><th className="r">Pay</th><th>Status</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.w.id}>
                      <td className="font-bold">{r.w.name}{!r.w.active && <span className="font-normal text-muted"> (left)</span>}</td>
                      <td className="r">{kg(r.raw)}</td>
                      <td className="r">{kg(r.peeled)}</td>
                      <td className={`r ${showWorst && worst?.w.id === r.w.id ? "font-semibold text-loss" : ""}`}>{r.wastage === null ? "—" : `${r.wastage.toFixed(0)}%`}</td>
                      <td className="r font-bold">{inr(r.pay)}</td>
                      <td>
                        {r.pay === 0 ? "—" : r.unpaid === 0 ? <span className="font-semibold text-gain">Paid ✓</span> : owner ? (
                          <QuickAction action={markWorkerPaid} hidden={{ workerId: r.w.id, from, to }} className={btnSmall}>Mark {inr(r.unpaid)} paid</QuickAction>
                        ) : <span className="text-warn">Due {inr(r.unpaid)}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><td className="font-bold">Total</td><td className="r font-bold">{kg(totRaw)}</td><td className="r font-bold">{kg(totPeeled)}</td><td className="r font-bold">{teamWastage === null ? "—" : `${teamWastage.toFixed(1)}%`}</td><td className="r font-extrabold">{inr(totPay)}</td><td><br /></td></tr>
                </tfoot>
              </table>
            </div>
          )}
          {showWorst && worst && (
            <p className="px-[18px] py-3 text-[13px] text-muted">
              {worst.w.name}&apos;s wastage is {((worst.wastage ?? 0) - (teamWastage ?? 0)).toFixed(0)}% above the team. On {kg(worst.raw)} raw that is about{" "}
              {kg((worst.raw * ((worst.wastage ?? 0) - (teamWastage ?? 0))) / 100)} less peeled garlic.
            </p>
          )}
          {noName.length > 0 && <p className="px-[18px] pb-3 text-[13px] text-muted">{noName.length} batch(es) this week were saved without a worker name.</p>}
        </div>

        <div className="flex flex-col gap-4">
          <div className="card">
            <h2 className="mb-3 text-[17px] font-bold">Add today&apos;s work</h2>
            <ActionForm action={addPeelBatch} className="flex flex-col gap-3">
              <div>
                <label htmlFor="l-worker" className="mb-1.5 block text-[13px] font-medium text-muted">Worker</label>
                <select id="l-worker" name="workerId" className="inp" required>
                  <option value="">Choose…</option>
                  {team.filter((w) => w.active).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="l-raw" className="mb-1.5 block text-[13px] font-medium text-muted">Raw given (kg)</label>
                  <input id="l-raw" name="rawKg" type="number" step="0.01" min="0" inputMode="decimal" className="inp" required />
                </div>
                <div>
                  <label htmlFor="l-peeled" className="mb-1.5 block text-[13px] font-medium text-muted">Peeled got (kg)</label>
                  <input id="l-peeled" name="peeledKg" type="number" step="0.01" min="0" inputMode="decimal" className="inp" required />
                </div>
              </div>
              <input type="hidden" name="date" value={today} />
              <SubmitButton>Save · moves garlic to peeled stock</SubmitButton>
              <p className="text-xs text-muted">This also does the &quot;Peel a batch&quot; step on the Stock screen, so you enter it once.</p>
            </ActionForm>
          </div>
          <div className="card">
            <h2 className="mb-2 text-[17px] font-bold">Workers</h2>
            <div className="mb-3 flex flex-wrap gap-2">
              {team.map((w) => (
                <span key={w.id} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${w.active ? "bg-[#eef0ec]" : "bg-[#f4f2ec] text-muted line-through"}`}>
                  {w.name}
                  {owner && (
                    <QuickAction action={setWorkerActive} hidden={{ id: w.id, active: w.active ? "0" : "1" }} className="text-[12px] text-muted no-underline" confirm={w.active ? `Mark ${w.name} as left?` : undefined}>
                      {w.active ? "×" : "undo"}
                    </QuickAction>
                  )}
                </span>
              ))}
            </div>
            <ActionForm action={addWorker} className="flex gap-2">
              <input name="name" aria-label="New worker name" placeholder="Name" className="inp" required />
              <SubmitButton className="h-[46px] shrink-0 rounded-xl border border-brand bg-white px-4 text-sm font-bold text-brand">+ Add</SubmitButton>
            </ActionForm>
          </div>
        </div>
      </div>
    </div>
  );
}
