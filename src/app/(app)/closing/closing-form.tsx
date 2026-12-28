"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { closePeriod } from "@/lib/costing";
import type { OpenPeriod } from "@/lib/closing";
import { inr, kg } from "@/lib/format";
import { closeWeek } from "../actions";

export function ClosingForm({ period, packing, usualPrice }: { period: OpenPeriod; packing: number; usualPrice: number }) {
  const [raw, setRaw] = useState("");
  const [peeled, setPeeled] = useState("");
  const [labourTyped, setLabour] = useState<string | null>(null); // null = worked out from peeling entries
  const labour = labourTyped ?? String(Math.round(period.labourPaid * 100) / 100);
  const ready = raw !== "" && peeled !== "";
  const r = closePeriod({ ...period, labourPaid: parseFloat(labour) || 0, closingRawKg: parseFloat(raw) || 0, closingPeeledKg: parseFloat(peeled) || 0 });
  const total = r.garlicPerKg + r.labourPerKg + packing;
  const box = (name: string, label: string, app: number, value: string, set: (v: string) => void) => (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-[15px] font-semibold">{label}</label>
      <input id={name} name={name} type="number" step="0.01" min="0" inputMode="decimal" className="inp !h-14 !text-2xl" value={value} onChange={(e) => set(e.target.value)} required />
      <div className="mt-1 text-[13px] text-muted">The app expects {kg(app)}</div>
    </div>
  );

  return (
    <ActionForm action={closeWeek} className="grid items-start gap-x-12 gap-y-9 lg:grid-cols-5" onSuccess={() => { setRaw(""); setPeeled(""); setLabour(null); }}>
      <input type="hidden" name="to" value={period.to} />
      <div className="card flex flex-col gap-4 lg:col-span-2">
        <div>
          <h2 className="text-[19px] font-bold leading-snug">Weigh what is left</h2>
          <p className="text-[14px] text-muted">Two weights, and check the labour amount.</p>
        </div>
        {box("closingRawKg", "Unpeeled garlic left (kg)", period.systemRawKg, raw, setRaw)}
        {box("closingPeeledKg", "Peeled garlic left (kg)", period.systemPeeledKg, peeled, setPeeled)}
        <div>
          <label htmlFor="labourPaid" className="mb-1.5 block text-[15px] font-semibold">Labour for these days (₹)</label>
          <input id="labourPaid" name="labourPaid" type="number" step="0.01" min="0" inputMode="decimal" className="inp !h-14 !text-2xl" value={labour} onChange={(e) => setLabour(e.target.value)} />
          <div className="mt-1 text-[13px] text-muted">From your peeling entries: {inr(period.labourPaid)}. Change it if you paid a different amount. If you pay monthly, leave it as it is.</div>
        </div>
        <SubmitButton>Close and lock these days</SubmitButton>
      </div>
      <div className="card lg:col-span-3" aria-live="polite">
        <h2 className="mb-2 text-[19px] font-bold leading-snug">Your real cost</h2>
        <Line label="Garlic you had" value={`${kg(period.openingRawKg + period.boughtKg)} · ${inr(period.openingRawValue + period.boughtValue)}`} />
        <Line label="Given for peeling, with repeats" value={kg(period.givenKg)} />
        <Line label="Peeled garlic you got" value={kg(period.peeledKg)} />
        <Line label="Labour" value={inr(parseFloat(labour) || 0)} />
        {!!period.fixedLabourKg && <Line label="Of this, typed on single orders" value={`${inr(period.fixedLabourValue ?? 0)} for ${kg(period.fixedLabourKg)}`} />}
        {!ready ? (
          <p className="mt-3 rounded-xl bg-warn-soft px-3.5 py-3 text-sm">Enter both weights to see your real cost per kg.</p>
        ) : r.error ? (
          <p role="alert" className="mt-3 rounded-xl bg-loss-soft px-3.5 py-3 text-sm font-semibold text-loss">{r.error}</p>
        ) : (
          <>
            <div className="my-3 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-ground p-3">
                <div className="text-[14px] text-muted">Peeling ratio</div>
                <div className="text-2xl font-bold">{r.ratioPct.toFixed(0)}%</div>
                <div className="text-[13px] text-muted">The rest came back, or was skin</div>
              </div>
              <div className="rounded-xl bg-ground p-3">
                <div className="text-[14px] text-muted">Real loss</div>
                <div className="text-2xl font-bold">{r.lossPct.toFixed(1)}%</div>
                <div className="text-[13px] text-muted">{kg(r.lossKg)} skin and waste</div>
              </div>
            </div>
            <Line label="Garlic per kg" value={inr(r.garlicPerKg, 2)} />
            <Line label="Labour per peeled kg" value={inr(r.labourPerKg, 2)} />
            <Line label="Packing per kg" value={inr(packing, 2)} />
            <div className="sum total mt-2">
              <span>Real cost per peeled kg</span>
              <b className="text-2xl">{inr(total, 2)}</b>
            </div>
            <p className="mt-2 text-sm text-ink-2">
              At {inr(usualPrice)} you keep {inr(usualPrice - total, 2)} per kg before delivery and rent.
              {r.spoiledKg > 0.05 && <> {kg(r.spoiledKg)} peeled garlic is missing or spoiled, worth {inr(r.spoilageCost)}.</>}
            </p>
          </>
        )}
      </div>
    </ActionForm>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line-soft py-2 text-[15px]">
      <span>{label}</span>
      <b className="text-right">{value}</b>
    </div>
  );
}
