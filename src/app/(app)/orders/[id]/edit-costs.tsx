"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { updateOrderCosts } from "../../actions";
import { CostFields, type OwnCosts } from "../cost-fields";

export function EditCosts(p: { id: number; own: OwnCosts; usual: Record<keyof OwnCosts, number>; deliveryCost: number }) {
  const [own, setOwn] = useState(p.own);
  const [delivery, setDelivery] = useState(String(p.deliveryCost));
  return (
    <details className="mt-3 border-t border-line pt-3">
      <summary className="cursor-pointer font-semibold text-brand hover:underline">Change costs of this order</summary>
      <ActionForm action={updateOrderCosts} resetOnSuccess={false} className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="id" value={p.id} />
        <CostFields value={own} usual={p.usual} onChange={setOwn} />
        <div>
          <label htmlFor="deliveryCost" className="mb-1 block text-[14px] font-medium text-ink-2">Delivery you paid (₹, whole order)</label>
          <input id="deliveryCost" name="deliveryCost" type="number" step="0.01" min="0" inputMode="decimal" className="inp" value={delivery} onChange={(e) => setDelivery(e.target.value)} />
        </div>
        <p className="text-[14px] text-muted">Leave a box empty for the normal cost. Type 0 if you paid nothing.</p>
        <SubmitButton>Save costs</SubmitButton>
      </ActionForm>
    </details>
  );
}
