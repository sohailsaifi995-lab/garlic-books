"use client";

import { useState } from "react";
import { maxMandiRate, peeledCostPerKg, rawCostPerKg } from "@/lib/calc";
import { inr } from "@/lib/format";

type Vals = Record<string, string>;

const FIELDS: [string, string][] = [
  ["rate", "Mandi rate (₹/kg)"],
  ["tax", "Mandi tax (%)"],
  ["tr", "Transport (₹/kg)"],
  ["waste", "Skin & waste loss (%)"],
  ["sell", "Your selling price (₹/kg)"],
  ["margin", "Margin you want (%)"],
  ["pack", "Packing + labour (₹/kg)"],
  ["del", "Delivery (₹/kg)"],
  ["fixed", "Rent & bills (₹/month)"],
  ["monthKg", "Kg you sell a month"],
];

export function Calculator({ defaults }: { defaults: Vals }) {
  const [v, setV] = useState<Vals>({ ...defaults, goal: "30000", have: "500" });
  const n = (k: string) => {
    const x = parseFloat(v[k]);
    return Number.isFinite(x) ? x : 0;
  };
  const keep = 1 - n("waste") / 100;
  const raw = rawCostPerKg(n("rate"), n("tax"), n("tr"));
  const peel = peeledCostPerKg(raw, n("waste"));
  const extra = n("pack") + n("del");
  const full = peel + extra;
  const ppk = n("sell") - full;
  const mg = n("sell") ? (ppk / n("sell")) * 100 : 0;
  const m = n("margin") / 100;
  const maxRate = maxMandiRate({ sellPrice: n("sell"), marginPct: n("margin"), extraPerKg: extra, wastagePct: n("waste"), transportPerKg: n("tr"), taxPct: n("tax") });
  const goalKg = ppk > 0 ? (n("goal") + n("fixed")) / ppk : 0;
  const havePeel = n("have") * keep;
  const gross = havePeel * ppk;
  const mk = n("monthKg");
  const need = mk > 0 && m < 1 ? (full * mk + n("fixed")) / (mk * (1 - m)) : 0;
  const ok = ppk > 0;
  const good = mg >= n("margin");
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });

  const box = !ok ? "border-loss bg-loss-soft" : good ? "border-gain bg-gain-soft" : "border-warn bg-warn-soft";

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="grid items-start gap-4 lg:gap-5 lg:grid-cols-5">
        <div className="card lg:col-span-3">
          <h2 className="text-[19px] font-bold leading-snug">Your numbers</h2>
          <p className="mb-3 text-[14px] text-muted">Filled from Settings. Change anything to try ideas.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {FIELDS.map(([k, label]) => (
              <div key={k}>
                <label htmlFor={"c-" + k} className="mb-1.5 block min-h-[32px] text-[14px] font-medium text-muted">{label}</label>
                <input id={"c-" + k} type="number" inputMode="decimal" className="inp" value={v[k]} onChange={set(k)} />
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setV({ ...defaults, goal: v.goal, have: v.have })} className="mt-3 text-sm font-semibold text-brand hover:underline">
            Reset to my Settings
          </button>
        </div>
        <div className="flex flex-col gap-4 lg:gap-5 lg:col-span-2">
          <div className="card">
            <h2 className="mb-1 text-[19px] font-bold leading-snug">Going to the mandi: what it really costs</h2>
            <Row l="Raw cost per kg (tax & transport)" r={inr(raw, 2)} />
            <Row l="Cost per kg of PEELED garlic" r={inr(peel, 2)} />
            <Row l="+ packing, labour, delivery" r={"+ " + inr(extra, 2)} />
            <div className="mt-1 flex justify-between border-t border-line pt-2.5 font-bold"><span>Full cost per kg</span><span className="text-lg">{inr(full, 2)}</span></div>
            <div className={`mt-3 rounded-xl border p-3.5 ${box}`}>
              <div className="text-sm">Selling at {inr(n("sell"))} per kg</div>
              <div className={`text-2xl font-bold ${ok ? "text-gain" : "text-loss"}`}>{ok ? "You earn " : "You lose "}{inr(Math.abs(ppk), 2)} per kg</div>
              <div className="text-sm font-semibold">
                {!ok ? "Loss on every kg. Don't buy at this rate." : good ? `Good buy: you keep ${Math.round(mg)}% (target ${n("margin")}%)` : `Profit, but only ${Math.round(mg)}%. Target is ${n("margin")}%.`}
              </div>
            </div>
          </div>
          <div className="dark-panel p-5">
            <div className="text-[15px] text-side-text">Highest mandi rate to keep {n("margin")}%</div>
            <div className="text-[28px] font-bold">{maxRate > 0 ? `${inr(maxRate, 2)} per kg` : "Not possible at this price"}</div>
            <div className="text-[14px] text-side-text">Before rent and bills</div>
          </div>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:gap-5 lg:grid-cols-3">
        <div className="card">
          <h2 className="mb-3 text-[19px] font-bold leading-snug">I want to earn this much a month</h2>
          <label htmlFor="c-goal" className="mb-1 block text-[14px] font-medium text-ink-2">Profit I want (₹)</label>
          <input id="c-goal" type="number" inputMode="decimal" className="inp" value={v.goal} onChange={set("goal")} />
          <Row l="Peeled garlic to sell" r={ppk > 0 ? `${Math.ceil(goalKg)} kg` : "Not possible: loss per kg"} />
          <Row l="Raw garlic to buy" r={ppk > 0 && keep > 0 ? `${Math.ceil(goalKg / keep)} kg` : "—"} />
          <Row l="That is about" r={ppk > 0 ? `${Math.ceil(goalKg / 30)} kg peeled a day` : "—"} />
        </div>
        <div className="card">
          <h2 className="mb-3 text-[19px] font-bold leading-snug">I have this much raw garlic</h2>
          <label htmlFor="c-have" className="mb-1 block text-[14px] font-medium text-ink-2">Raw garlic (kg)</label>
          <input id="c-have" type="number" inputMode="decimal" className="inp" value={v.have} onChange={set("have")} />
          <Row l="Peeled you'll get" r={`${Math.round(havePeel)} kg`} />
          <Row l="Profit before rent & bills" r={inr(gross)} />
          <Row l="Profit after rent & bills" r={<span className={gross - n("fixed") >= 0 ? "text-gain" : "text-loss"}>{inr(gross - n("fixed"))}</span>} />
        </div>
        <div className="card">
          <h2 className="mb-3 text-[19px] font-bold leading-snug">Price and volume</h2>
          <div className="rounded-md bg-brand-soft p-4">
            <div className="text-[15px]">To keep {n("margin")}% at {mk} kg a month, sell at</div>
            <div className="text-[26px] font-bold">{inr(need, 2)} per kg</div>
          </div>
          <Row l="No-loss point at your price" r={ppk > 0 ? `${Math.ceil(n("fixed") / ppk)} kg a month` : "never (loss per kg)"} />
        </div>
      </div>
    </div>
  );
}

function Row({ l, r }: { l: string; r: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-2 text-[15px]">
      <span>{l}</span>
      <b className="text-right">{r}</b>
    </div>
  );
}
