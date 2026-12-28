"use client";

import { useState } from "react";
import { setPurchasePacking } from "../actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { btnPrimary } from "@/components/ui";
import { inr } from "@/lib/format";

/** Packing you paid for one purchase, in ₹ per peeled kg. Every order from this garlic uses it. */
export function PackingEntry({ id, no, perKg, soldKg, amount }: { id: number; no: number; perKg: number | null; soldKg: number; amount: number }) {
  const [edit, setEdit] = useState(false);
  const open = edit || perKg === null;
  return (
    <div className={open ? "my-2 rounded-xl bg-warn-soft px-3.5 py-3" : ""}>
      {!open && (
        <div className="sum">
          <span>
            Packing
            <span className="block text-[14px] font-normal leading-snug text-muted">
              {inr(perKg ?? 0, 2)} per kg{" · "}
              <button type="button" onClick={() => setEdit(true)} className="font-medium text-brand hover:underline" aria-label={`Change packing cost of purchase ${no}`}>Change</button>
            </span>
          </span>
          <span className="whitespace-nowrap"><span className="text-muted">− </span>{inr(amount)}</span>
        </div>
      )}
      {open && (
        <ActionForm action={setPurchasePacking} resetOnSuccess={false} onSuccess={() => setEdit(false)} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={id} />
          <label htmlFor={`pack-${id}`} className="font-semibold">Packing cost you paid for this garlic (₹ per kg)</label>
          <div className="flex gap-2">
            <input id={`pack-${id}`} name="packingPerKg" type="number" min="0" step="0.01" inputMode="decimal" className="inp" defaultValue={perKg ?? ""} required />
            <SubmitButton className={`${btnPrimary} shrink-0`}>Save</SubmitButton>
            {edit && <button type="button" onClick={() => setEdit(false)} className="h-11 shrink-0 px-2 text-[15px] font-medium text-brand hover:underline">Cancel</button>}
          </div>
          <p className="text-[14px] text-warn">{perKg === null ? "Counted as ₹0 until you write it. " : ""}It is multiplied by the kg sold{soldKg > 0 ? `, ${Math.round(soldKg * 10) / 10} kg so far` : ""}. Type 0 if you paid nothing.</p>
        </ActionForm>
      )}
    </div>
  );
}
