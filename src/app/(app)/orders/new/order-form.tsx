"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { createOrder, lookupCustomer } from "../../actions";
import { SubmitButton } from "@/components/action-form";
import { costFromLots, lowestPrice, takeLots, type Lot } from "@/lib/costing";
import { inr } from "@/lib/format";
import { shortDate } from "@/lib/dates";

import { CostFields, type OwnCosts } from "../cost-fields";

type Found = Awaited<ReturnType<typeof lookupCustomer>>;

export function OrderForm(props: {
  types: string[];
  lots: Lot[];
  packing: number;
  packingMissing: boolean;
  labour: number;
  peeledStock: number;
  usualPrice: number;
  deliveryCost: number;
  marginPct: number;
  closedTo: string | null;
  creditLimit: number;
  today: string;
  tomorrow: string;
  prefillPhone: string;
  showProfit: boolean;
  hasPurchase: boolean;
}) {
  const [state, action] = useActionState(createOrder, null);
  const [phone, setPhone] = useState(props.prefillPhone);
  const [found, setFound] = useState<Found>(null);
  const [checked, setChecked] = useState("");
  const [, startLookup] = useTransition();
  const [name, setName] = useState("");
  const [altPhone, setAltPhone] = useState("");
  const [address, setAddress] = useState("");
  const [type, setType] = useState(props.types[0] ?? "Home");
  const [kgVal, setKg] = useState("");
  const [rate, setRate] = useState(String(props.usualPrice));
  const [delivery, setDelivery] = useState(String(props.deliveryCost));
  const [own, setOwn] = useState<OwnCosts>({ garlicCost: "", labourCost: "", packingCost: "" });
  const [pay, setPay] = useState("paid");
  const [paidAmt, setPaidAmt] = useState("");
  const kgRef = useRef<HTMLInputElement>(null);

  const digits = phone.replace(/\D/g, "").slice(-10);
  useEffect(() => {
    if (digits.length !== 10 || digits === checked) return;
    startLookup(async () => {
      const r = await lookupCustomer(digits);
      setChecked(digits);
      setFound(r);
      if (r) {
        setName(r.name);
        setAltPhone(r.altPhone);
        setAddress(r.address);
        setType(r.type);
        if (r.usualRate) setRate(String(r.usualRate));
        setTimeout(() => kgRef.current?.focus(), 50);
      }
    });
  }, [digits, checked]);

  const k = parseFloat(kgVal) || 0;
  const r = parseFloat(rate) || 0;
  const dCost = parseFloat(delivery) || 0;
  const [from] = takeLots(props.lots, k);
  const usual = { garlicCost: costFromLots(props.lots, k), labourCost: props.labour, packingCost: props.packing };
  const cost = (key: keyof OwnCosts) => (own[key] === "" ? usual[key] : parseFloat(own[key]) || 0);
  const costPerKg = cost("garlicCost") + cost("labourCost") + cost("packingCost");
  const sale = k * r;
  const garlic = k * costPerKg;
  const profit = sale - garlic - dCost;
  const price = (marginPct: number) => lowestPrice({ costPerKg, kg: k, delivery: dCost, charged: 0, marginPct });
  const minRate = price(0);
  const goodRate = price(props.marginPct);
  const after = props.peeledStock - k;

  return (
    <form action={action} className="grid items-start gap-4 lg:gap-5 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2 lg:gap-5">
      <section className="card flex flex-col gap-4">
        <h2 className="text-[19px] font-bold">Who is buying?</h2>
        <div className="grid gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="phone" className="mb-1 block text-[14px] font-medium text-ink-2">Phone number</label>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              className="inp"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoFocus={!props.prefillPhone}
              placeholder="10-digit number"
              required
            />
          </div>
          <div>
            <label htmlFor="name" className="mb-1 block text-[14px] font-medium text-ink-2">Name</label>
            <input id="name" name="name" className="inp" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="altPhone" className="mb-1 block text-[14px] font-medium text-ink-2">Other phone (optional)</label>
            <input id="altPhone" name="altPhone" type="tel" className="inp" value={altPhone} onChange={(e) => setAltPhone(e.target.value)} />
          </div>
        </div>
        {digits.length === 10 && checked === digits && (
          found ? (
            <div className="rounded-md bg-gain-soft px-4 py-3 text-[15px]">
              <b>Old customer found.</b> Details filled in. {found.orderCount} order{found.orderCount === 1 ? "" : "s"} so far
              {found.last ? `, last on ${shortDate(found.last.date)} (${found.last.kg} kg at ${inr(found.last.rate)})` : ""}.{" "}
              <Link href={`/customers/${found.id}`} className="font-semibold underline">Past orders</Link>
              {found.owes > 0 && (
                <div className={`mt-1 font-semibold ${found.owes > props.creditLimit ? "text-loss" : "text-warn"}`}>
                  They already owe you {inr(found.owes)}{found.owes > props.creditLimit ? " — more than your limit" : ""}.
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-md bg-ground px-4 py-3 text-[15px]">New customer. Fill name and address once; next time it fills by itself.</div>
          )
        )}
        <div>
          <label htmlFor="address" className="mb-1 block text-[14px] font-medium text-ink-2">Address</label>
          <input id="address" name="address" className="inp" value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div>
          <span className="mb-1 block text-[14px] font-medium text-ink-2">Customer type</span>
          <input type="hidden" name="type" value={type} />
          <div className="pick">
            {props.types.map((t) => (
              <button type="button" key={t} onClick={() => setType(t)} aria-pressed={type === t}>{t}</button>
            ))}
          </div>
        </div>
        {found?.last && (
          <div className="flex items-center justify-between gap-3 rounded-md bg-brand-soft px-4 py-3">
            <div className="text-sm"><div className="text-muted">Last time</div><b>{found.last.kg} kg at {inr(found.last.rate)}</b></div>
            <button
              type="button"
              className="h-11 rounded-md border border-brand bg-white px-4 text-sm font-semibold text-brand"
              onClick={() => { setKg(String(found.last!.kg)); setRate(String(found.last!.rate)); }}
            >
              Repeat this
            </button>
          </div>
        )}

      </section>
      <section className="card flex flex-col gap-4">
        <h2 className="text-[19px] font-bold">How much garlic?</h2>
        <div className="pick" role="group" aria-label="Quick kg">
          {[1, 2, 5, 10, 15, 20].map((q) => (
            <button type="button" key={q} onClick={() => setKg(String(q))} aria-pressed={k === q}>{q} kg</button>
          ))}
        </div>
        <div className="grid grid-cols-2 items-end gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="kg" className="mb-1 block text-[14px] font-medium text-ink-2">Peeled garlic (kg)</label>
            <input ref={kgRef} id="kg" name="kg" type="number" step="0.01" min="0" inputMode="decimal" className="inp" value={kgVal} onChange={(e) => setKg(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="rate" className="mb-1 block text-[14px] font-medium text-ink-2">Rate per kg (₹)</label>
            <input id="rate" name="rate" type="number" step="0.01" min="0" inputMode="decimal" className="inp" value={rate} onChange={(e) => setRate(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="deliveryCost" className="mb-1 block text-[14px] font-medium text-ink-2">Delivery cost (₹)</label>
            <input id="deliveryCost" name="deliveryCost" type="number" step="1" min="0" inputMode="decimal" className="inp" value={delivery} onChange={(e) => setDelivery(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="date" className="mb-1 block text-[14px] font-medium text-ink-2">Order date</label>
            <input id="date" name="date" type="date" className="inp" defaultValue={props.today} />
          </div>
          <div>
            <label htmlFor="deliveryDate" className="mb-1 block text-[14px] font-medium text-ink-2">Delivery date</label>
            <input id="deliveryDate" name="deliveryDate" type="date" className="inp" defaultValue={props.tomorrow} />
          </div>
        </div>
        <p className="-mt-1 text-[14px] text-muted">Delivery is free for the customer. You pay this, so it is taken from your profit.</p>
        {props.showProfit && (
          <details>
            <summary className="cursor-pointer text-[15px] font-medium text-brand">Different cost for this order?</summary>
            <p className="my-2 text-[14px] text-muted">Leave a box empty for the normal cost. Type 0 if you paid nothing.</p>
            <CostFields value={own} usual={usual} onChange={setOwn} />
          </details>
        )}
      </section>
      <section className="card flex flex-col gap-4">
        <h2 className="text-[19px] font-bold">Payment</h2>
        <div>
          <input type="hidden" name="payStatus" value={pay} />
          <div className="flex flex-wrap items-center gap-3">
            <div className="pick">{[["paid", "Paid"], ["later", "Pay later"], ["part", "Part paid"]].map(([v, l]) => (
              <button type="button" key={v} onClick={() => setPay(v)} aria-pressed={pay === v}>{l}</button>
            ))}</div>
            {pay === "part" && (
              <input name="amountPaid" aria-label="Amount paid now" type="number" min="0" inputMode="decimal" className="inp !w-40" placeholder="Paid now ₹" value={paidAmt} onChange={(e) => setPaidAmt(e.target.value)} />
            )}
          </div>
        </div>
        <div>
          <label htmlFor="notes" className="mb-1 block text-[14px] font-medium text-ink-2">Note (optional)</label>
          <input id="notes" name="notes" className="inp" placeholder="e.g. deliver before 10 am" />
        </div>
      </section>
      </div>

      <div className="flex flex-col gap-4 lg:sticky lg:top-8">
        <div className="slip">
          <h2 className="mb-2 text-lg font-bold">This order</h2>
          <Row label={`Customer pays${k ? ` (${k} × ${inr(r)})` : ""}`} value={<b>{inr(sale)}</b>} />
          {props.showProfit && (
            <>
              <Row label={`Garlic (${inr(cost("garlicCost"), 2)}/kg)`} value={`− ${inr(k * cost("garlicCost"))}`} muted />
              <Row label={`Labour (${inr(cost("labourCost"), 2)}/kg)`} value={`− ${inr(k * cost("labourCost"))}`} muted />
              <Row label={`Packing (${inr(cost("packingCost"), 2)}/kg)`} value={`− ${inr(k * cost("packingCost"))}`} muted />
              {props.packingMissing && own.packingCost === "" && <p className="py-1 text-[14px] text-warn">Packing is not written for this garlic yet. <Link href="/cash" className="font-semibold underline">Write it in Cash flow</Link></p>}
              <Row label="Delivery, paid by you" value={`− ${inr(dCost)}`} muted />
              <div className="sum total mt-1.5">
                <b>Your profit</b>
                <span className={`text-[28px] font-bold leading-none ${k > 0 && profit < 0 ? "text-loss" : ""}`}>{k > 0 ? inr(profit) : "—"}</span>
              </div>
              {k > 0 && <div className="text-right text-[14px] text-muted">{inr(profit / k, 2)} per kg</div>}
              {k > 0 && r > 0 && r < minRate && (
                <div className="mt-3 text-[15px] text-loss">
                  You lose money at this rate. Go above <b>{inr(Math.ceil(minRate))} per kg</b>.
                </div>
              )}
              {k > 0 && r >= minRate && (
                <div className="mt-3 text-[15px] text-ink-2">No-loss rate {inr(Math.ceil(minRate))} · for {props.marginPct}% margin {inr(Math.ceil(goodRate))}</div>
              )}
              {k > 0 && from.length > 0 && own.garlicCost === "" && (
                <p className="mt-3 text-[14px] text-muted">Garlic from: {from.map((l) => `${l.label}, ${Math.round(l.kg * 10) / 10} kg at ${inr(l.value / l.kg)}`).join(" + ")}</p>
              )}
              <p className="mt-2 text-[14px] text-muted">Cost is an estimate{props.closedTo ? ` from the week closed on ${shortDate(props.closedTo)}` : ""}. Weekly closing makes it final.</p>
              {!props.hasPurchase && (
                <div className="mt-3 rounded-md bg-warn-soft px-3 py-2 text-[15px]">Add a garlic purchase first so the app knows your garlic cost.</div>
              )}
            </>
          )}
          <Row label="Peeled stock after" value={<b className={after < 0 ? "text-loss" : ""}>{Math.round(props.peeledStock * 10) / 10} → {Math.round(after * 10) / 10} kg</b>} />
          {after < 0 && <p className="text-sm text-loss">Not enough peeled garlic. Peel more before delivery.</p>}
          <div className="mt-3 hidden lg:block">
            <SubmitButton>Save order</SubmitButton>
          </div>
          {state?.message && <p role="alert" className="mt-2 text-sm font-semibold text-loss">{state.message}</p>}
          <p className="mt-2 text-center text-[14px] text-muted">After saving you get the bill with a WhatsApp button.</p>
        </div>
      </div>

      {/* Phone: total and Save always in reach */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5 lg:hidden">
        {state?.message && <p className="mb-2 text-[15px] font-semibold text-loss">{state.message}</p>}
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-[22px] font-bold">{inr(sale)}</div>
            {props.showProfit && <div className={`text-[14px] font-semibold ${profit < 0 ? "text-loss" : "text-gain"}`}>{k > 0 ? `${profit < 0 ? "Loss" : "Profit"} ${inr(Math.abs(profit))}` : "Type the kg"}</div>}
          </div>
          <SubmitButton className="inline-flex h-[52px] flex-1 items-center justify-center rounded-xl bg-accent text-[17px] font-bold text-side disabled:opacity-60">Save order</SubmitButton>
        </div>
      </div>
    </form>
  );
}

function Row({ label, value, muted }: { label: string; value: React.ReactNode; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-1.5 text-[15px] ${muted ? "text-muted" : ""}`}>
      <span>{label}</span>
      <span className="whitespace-nowrap text-right">{value}</span>
    </div>
  );
}
