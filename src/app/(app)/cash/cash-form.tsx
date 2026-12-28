"use client";

import { useState } from "react";
import { addCashEntry } from "../actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field } from "@/components/ui";

export function CashForm({ today }: { today: string }) {
  const [kind, setKind] = useState("in");
  return (
    <ActionForm action={addCashEntry} className="flex flex-col gap-3.5">
      <input type="hidden" name="kind" value={kind} />
      <div className="pick" role="group" aria-label="In or out">
        <button type="button" aria-pressed={kind === "in"} onClick={() => setKind("in")}>I put money in</button>
        <button type="button" aria-pressed={kind === "out"} onClick={() => setKind("out")}>I took money out</button>
      </div>
      <div className="grid grid-cols-[2fr_3fr] gap-3">
        <Field label="Amount (₹)" htmlFor="c-amount"><input id="c-amount" name="amount" type="number" min="1" step="1" inputMode="decimal" className="inp" required /></Field>
        <Field label="Date" htmlFor="c-date"><input id="c-date" name="date" type="date" className="inp" defaultValue={today} max={today} /></Field>
      </div>
      <Field label="Note" htmlFor="c-note"><input id="c-note" name="note" className="inp" placeholder={kind === "in" ? "e.g. first investment, loan from family" : "e.g. for home"} /></Field>
      <SubmitButton>{kind === "in" ? "Add this money" : "Take this money out"}</SubmitButton>
    </ActionForm>
  );
}
