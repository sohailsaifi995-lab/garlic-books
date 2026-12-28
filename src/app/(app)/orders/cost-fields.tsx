"use client";

export type OwnCosts = { garlicCost: string; labourCost: string; packingCost: string };

const LABELS: [keyof OwnCosts, string][] = [
  ["garlicCost", "Garlic (₹/kg)"],
  ["labourCost", "Labour (₹/kg)"],
  ["packingCost", "Packing (₹/kg)"],
];

/** Empty box = the normal cost. A typed number, even 0, is kept for this order only. */
export function CostFields({ value, usual, onChange }: { value: OwnCosts; usual: Record<keyof OwnCosts, number>; onChange: (v: OwnCosts) => void }) {
  return (
    <div className="grid grid-cols-3 items-end gap-3">
      {LABELS.map(([k, label]) => (
        <div key={k}>
          <label htmlFor={k} className="mb-1 block text-[14px] font-medium text-ink-2">{label}</label>
          <input id={k} name={k} type="number" step="0.01" min="0" inputMode="decimal" className="inp" placeholder={usual[k].toFixed(2)} value={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.value })} />
        </div>
      ))}
    </div>
  );
}
