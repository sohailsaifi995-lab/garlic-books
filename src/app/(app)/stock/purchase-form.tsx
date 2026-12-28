"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { peeledCostPerKg, rawCostPerKg } from "@/lib/calc";
import { inr } from "@/lib/format";
import { addPurchase } from "../actions";

export function PurchaseForm(p: {
  today: string;
  taxPct: number;
  transportPerKg: number;
  lossPct: number;
  usualPrice: number;
  extraPerKg: number;
}) {
  const [v, setV] = useState({ rawKg: "", rate: "", taxPct: String(p.taxPct), transportPerKg: String(p.transportPerKg), wastagePct: String(p.lossPct) });
  const n = (k: keyof typeof v) => parseFloat(v[k]) || 0;
  const raw = rawCostPerKg(n("rate"), n("taxPct"), n("transportPerKg"));
  const peel = peeledCostPerKg(raw, n("wastagePct"));
  const per = p.usualPrice - peel - p.extraPerKg;
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  const ready = n("rate") > 0;

  const field = (k: keyof typeof v, label: string, hint?: string) => (
    <div>
      <label htmlFor={"p-" + k} className="mb-1 block text-[14px] font-medium text-ink-2">{label}</label>
      <input id={"p-" + k} name={k} type="number" step="0.01" min="0" inputMode="decimal" className="inp" value={v[k]} onChange={set(k)} required={k === "rawKg" || k === "rate"} />
      {hint && <div className="mt-1 text-[14px] text-muted">{hint}</div>}
    </div>
  );

  return (
    <ActionForm action={addPurchase} className="grid items-start gap-4 lg:gap-5 lg:grid-cols-5" onSuccess={() => setV((x) => ({ ...x, rawKg: "", rate: "" }))}>
      <div id="buy" className="card flex flex-col gap-3.5 lg:col-span-3">
        <div>
          <h2 className="text-[19px] font-bold leading-snug">Add purchase</h2>
          <p className="text-[14px] text-muted">The cost on the right changes as you type.</p>
        </div>
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="p-date" className="mb-1 block text-[14px] font-medium text-ink-2">Date</label>
            <input id="p-date" name="date" type="date" className="inp" defaultValue={p.today} />
          </div>
          <div>
            <label htmlFor="p-mandi" className="mb-1 block text-[14px] font-medium text-ink-2">Mandi / seller</label>
            <input id="p-mandi" name="mandi" className="inp" />
          </div>
          {field("rawKg", "Raw garlic bought (kg)")}
          {field("rate", "Mandi rate (₹ per kg)")}
          {field("taxPct", "Mandi tax (%)")}
          {field("transportPerKg", "Transport (₹ per kg)", "Paid per trip? Trip cost ÷ kg")}
          {field("wastagePct", "Skin & waste loss (%)", "Not the unpeeled garlic you peel again")}
          <div>
            <label htmlFor="p-paid" className="mb-1 block text-[14px] font-medium text-ink-2">Paid now (₹)</label>
            <input id="p-paid" name="amountPaid" type="number" min="0" step="1" inputMode="decimal" className="inp" placeholder="Full amount" />
          </div>
        </div>
      </div>
      <div className="slip flex flex-col lg:col-span-2">
        <h2 className="mb-1 text-[19px] font-bold leading-snug">What this garlic should cost</h2>
        <div className="flex justify-between py-2 text-[15px]"><span>Raw cost per kg <span className="text-[14px] text-muted">(tax & transport)</span></span><b>{ready ? inr(raw, 2) : "—"}</b></div>
        <div className="sum total my-1">
          <span>Garlic per peeled kg (estimate)</span>
          <b className="text-2xl">{ready ? inr(peel, 2) : "—"}</b>
        </div>
        <div className="flex justify-between py-2 text-[15px]"><span>Total you pay</span><b>{ready ? inr(Math.round(raw * n("rawKg"))) : "—"}</b></div>
        <div className="flex justify-between py-2 text-[15px]"><span>Peeled garlic you will get</span><b>{Math.round(n("rawKg") * (1 - n("wastagePct") / 100))} kg</b></div>
        {ready && (
          <div className={`mt-3 text-[15px] ${per > 0 ? "text-muted" : "text-loss"}`}>
            {per > 0
              ? `At your usual ${inr(p.usualPrice)}, you keep about ${inr(per, 2)} per kg before delivery and rent (${Math.round((per / p.usualPrice) * 100)}%).`
              : `At your usual ${inr(p.usualPrice)} you lose ${inr(-per, 2)} per kg. Bargain harder or raise your price.`}
          </div>
        )}
        <div className="mt-3">
          <SubmitButton>Save purchase · add to stock</SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}
