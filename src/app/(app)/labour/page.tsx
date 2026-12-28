import Link from "next/link";
import { and, asc, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { peelBatches, workers } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { addDays, isDate, shortDate, startOfWeek, todayIST } from "@/lib/dates";
import { inr, kg } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { ActionForm, QuickAction, SubmitButton } from "@/components/action-form";
import { PeelForm } from "@/components/peel-form";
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
      const pay = bs.reduce((a, b) => a + b.pay, 0);
      const unpaid = bs.filter((b) => !b.paid).reduce((a, b) => a + b.pay, 0);
      return { w, raw, peeled, pay, unpaid, ratio: raw ? (peeled / raw) * 100 : null, back: bs.reduce((a, b) => a + b.returnedKg, 0), n: bs.length };
    })
    .filter((r) => r.w.active || r.n > 0);
  const noName = batches.filter((b) => !b.workerId);
  const totRaw = batches.reduce((a, b) => a + b.rawKg, 0);
  const totPeeled = batches.reduce((a, b) => a + b.peeledKg, 0);
  const totPay = rows.reduce((a, r) => a + r.pay, 0);
  const totUnpaid = rows.reduce((a, r) => a + r.unpaid, 0);
  const totBack = batches.reduce((a, b) => a + b.returnedKg, 0);
  const teamRatio = totRaw ? (totPeeled / totRaw) * 100 : null;
  const days = Math.max(1, Math.min(7, (today >= to ? 7 : Math.round((Date.parse(today) - Date.parse(from)) / 86400000) + 1)));
  const worst = rows.filter((r) => r.ratio !== null && r.raw >= 20).sort((a, b) => (a.ratio ?? 0) - (b.ratio ?? 0))[0];
  const showWorst = worst && teamRatio !== null && teamRatio - (worst.ratio ?? 0) >= 3;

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
      <div className="figures">
        <Stat label="Peeled this week" value={kg(totPeeled)} sub={`From ${kg(totRaw)} raw`} />
        <Stat label="Pay still due" value={inr(totUnpaid)} sub={`${inr(s.labourPerKg)} per peeled kg · week total ${inr(totPay)}`} />
        <Stat label="Peeling ratio" value={teamRatio === null ? "—" : `${teamRatio.toFixed(0)}%`} sub={`${kg(totBack)} came back unpeeled`} />
        <Stat label="Peeled per day" value={kg(totPeeled / days)} sub={`${rows.filter((r) => r.n > 0).length} workers`} />
      </div>

      <div className="grid items-start gap-4 lg:gap-5 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <h2 className="mb-2 text-[19px] font-bold leading-snug">This week by worker</h2>
          {rows.length === 0 ? (
            <div className="pb-4"><Empty>Add your workers on the right, then save their work each day.</Empty></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl min-w-[600px]">
                <thead><tr><th>Worker</th><th className="r">Raw given</th><th className="r">Peeled got</th><th className="r">Back unpeeled</th><th className="r">Ratio</th><th className="r">Pay</th><th>Status</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.w.id}>
                      <td className="font-bold">{r.w.name}{!r.w.active && <span className="font-normal text-muted"> (left)</span>}</td>
                      <td className="r">{kg(r.raw)}</td>
                      <td className="r">{kg(r.peeled)}</td>
                      <td className="r">{kg(r.back)}</td>
                      <td className={`r ${showWorst && worst?.w.id === r.w.id ? "font-semibold text-loss" : ""}`}>{r.ratio === null ? "—" : `${r.ratio.toFixed(0)}%`}</td>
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
                  <tr><td className="font-bold">Total</td><td className="r font-bold">{kg(totRaw)}</td><td className="r font-bold">{kg(totPeeled)}</td><td className="r font-bold">{kg(totBack)}</td><td className="r font-bold">{teamRatio === null ? "—" : `${teamRatio.toFixed(0)}%`}</td><td className="r font-bold">{inr(totPay)}</td><td><br /></td></tr>
                </tfoot>
              </table>
            </div>
          )}
          {showWorst && worst && (
            <p className="py-3 text-[14px] text-muted">
              {worst.w.name}&apos;s ratio is {((teamRatio ?? 0) - (worst.ratio ?? 0)).toFixed(0)} points below the team. A low ratio means the same garlic is given again, so labour per kg goes up. Check the machine or the garlic quality.
            </p>
          )}
          {noName.length > 0 && <p className="pb-3 text-[14px] text-muted">{noName.length} batch(es) this week were saved without a worker name.</p>}
        </div>

        <div className="flex flex-col gap-4 lg:gap-5">
          <div className="card">
            <h2 className="mb-3 text-[19px] font-bold leading-snug">Add today&apos;s work</h2>
            <PeelForm action={addPeelBatch} team={team.filter((w) => w.active)} today={today} rate={s.labourPerKg} />
          </div>
          <div className="card">
            <h2 className="mb-2 text-[19px] font-bold leading-snug">Workers</h2>
            <div className="mb-3 flex flex-wrap gap-2">
              {team.map((w) => (
                <span key={w.id} className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm ${w.active ? "bg-ground" : "bg-ground text-muted line-through"}`}>
                  {w.name}
                  {owner && (
                    <QuickAction action={setWorkerActive} hidden={{ id: w.id, active: w.active ? "0" : "1" }} className="text-[14px] text-muted no-underline" confirm={w.active ? `Mark ${w.name} as left?` : undefined}>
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
