"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, type ActionState } from "@/components/action-form";
import { batchPay, peelStats } from "@/lib/costing";
import { inr } from "@/lib/format";

const BLANK = { rawKg: "", peeledKg: "", returnedKg: "" };

export function PeelForm(p: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  team: { id: number; name: string }[];
  today: string;
  rate: number;
}) {
  const [v, setV] = useState(BLANK);
  const [repeat, setRepeat] = useState(false);
  const [rate, setRate] = useState(String(p.rate));
  const n = (k: keyof typeof v) => parseFloat(v[k]) || 0;
  const given = n("rawKg");
  const stats = peelStats([{ rawKg: given, peeledKg: n("peeledKg"), returnedKg: n("returnedKg") }]);
  const skin = given - n("peeledKg") - n("returnedKg");
  const filled = given > 0 && n("peeledKg") > 0;
  const box = (k: keyof typeof v, label: string) => (
    <div>
      <label htmlFor={"pl-" + k} className="mb-1 block text-[14px] font-medium text-ink-2">{label}</label>
      <input id={"pl-" + k} name={k} type="number" step="0.01" min="0" inputMode="decimal" className="inp" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} required />
    </div>
  );

  return (
    <ActionForm action={p.action} className="flex flex-col gap-3" onSuccess={() => { setV(BLANK); setRate(String(p.rate)); }}>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="pl-worker" className="mb-1 block text-[14px] font-medium text-ink-2">Who peeled</label>
          <select id="pl-worker" name="workerId" className="inp" required>
            <option value="">Choose…</option>
            {p.team.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="pl-date" className="mb-1 block text-[14px] font-medium text-ink-2">Date</label>
          <input id="pl-date" name="date" type="date" className="inp" defaultValue={p.today} max={p.today} />
        </div>
      </div>
      <input type="hidden" name="repeat" value={repeat ? "1" : "0"} />
      <div className="pick">
        <button type="button" aria-pressed={!repeat} onClick={() => setRepeat(false)}>New garlic</button>
        <button type="button" aria-pressed={repeat} onClick={() => setRepeat(true)}>Peeling again</button>
      </div>
      {box("rawKg", "Given for peeling (kg)")}
      <div className="grid grid-cols-2 gap-2.5">
        {box("peeledKg", "Peeled got (kg)")}
        {box("returnedKg", "Unpeeled returned (kg)")}
      </div>
      <div>
        <label htmlFor="pl-rate" className="mb-1 block text-[14px] font-medium text-ink-2">Labour per peeled kg (₹)</label>
        <input id="pl-rate" name="labourRate" type="number" step="0.01" min="0" inputMode="decimal" className="inp" value={rate} onChange={(e) => setRate(e.target.value)} />
        <div className="mt-1 text-[13px] text-muted">Type 0 if you don&apos;t pay for this work</div>
      </div>
      {filled && (
        <div className={`border-y border-line py-2.5 text-[15px] ${skin < 0 ? "text-loss" : ""}`}>
          {skin < 0 ? (
            "Peeled + returned is more than you gave. Check the weights."
          ) : (
            <>
              Peeling ratio <b>{stats.ratioPct!.toFixed(0)}%</b> · skin and waste <b>{skin.toFixed(1)} kg</b> · labour <b>{inr(batchPay(n("peeledKg"), parseFloat(rate) || 0))}</b>
            </>
          )}
        </div>
      )}
      <SubmitButton>Save peeling</SubmitButton>
      <p className="text-[13px] text-muted">Returned garlic goes back into raw stock, so you can give it again.</p>
    </ActionForm>
  );
}
