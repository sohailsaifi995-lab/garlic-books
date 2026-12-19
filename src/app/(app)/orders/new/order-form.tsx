"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { createOrder, lookupCustomer } from "../../actions";
import { SubmitButton } from "@/components/action-form";
import { inr } from "@/lib/format";
import { shortDate } from "@/lib/dates";

type Found = Awaited<ReturnType<typeof lookupCustomer>>;

export function OrderForm(props: {
  types: string[];
  garlicCost: number;
  packing: number;
  labour: number;
  peeledStock: number;
  usualPrice: number;
  deliveryCost: number;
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
  const [deliveryCost, setDeliveryCost] = useState(String(props.deliveryCost));
  const [deliveryCharge, setDeliveryCharge] = useState("0");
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
  const dCost = parseFloat(deliveryCost) || 0;
  const dCharge = parseFloat(deliveryCharge) || 0;
  const costPerKg = props.garlicCost + props.packing + props.labour;
  const sale = k * r + dCharge;
  const garlic = k * costPerKg;
  const profit = sale - garlic - dCost;
  const minRate = k > 0 ? (garlic + dCost - dCharge) / k : costPerKg;
  const after = props.peeledStock - k;

  const chip = (on: boolean) =>
    `h-10 rounded-full border px-4 text-sm font-medium ${on ? "border-brand bg-brand text-white" : "border-[#d9d4c7] bg-white"}`;

  return (
    <form action={action} className="grid items-start gap-4 lg:grid-cols-3">
      <div className="card flex flex-col gap-4 lg:col-span-2">
        <h2 className="text-lg font-bold">Customer</h2>
        <div className="grid gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="phone" className="mb-1.5 block text-[13px] font-medium text-muted">Phone number</label>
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
            <label htmlFor="name" className="mb-1.5 block text-[13px] font-medium text-muted">Name</label>
            <input id="name" name="name" className="inp" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="altPhone" className="mb-1.5 block text-[13px] font-medium text-muted">Other phone (optional)</label>
            <input id="altPhone" name="altPhone" type="tel" className="inp" value={altPhone} onChange={(e) => setAltPhone(e.target.value)} />
          </div>
        </div>
        {digits.length === 10 && checked === digits && (
          found ? (
            <div className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-sm text-[#173f2a]">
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
            <div className="rounded-xl bg-[#eef0ec] px-3.5 py-2.5 text-sm">New customer. Fill name and address once; next time it fills by itself.</div>
          )
        )}
        <div>
          <label htmlFor="address" className="mb-1.5 block text-[13px] font-medium text-muted">Address</label>
          <input id="address" name="address" className="inp" value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-muted">Customer type</span>
          <input type="hidden" name="type" value={type} />
          <div className="flex flex-wrap gap-2">
            {props.types.map((t) => (
              <button type="button" key={t} className={chip(type === t)} onClick={() => setType(t)} aria-pressed={type === t}>{t}</button>
            ))}
          </div>
        </div>
        {found?.last && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[#b9b3a3] px-3.5 py-2.5">
            <div className="text-sm"><div className="text-muted">Last time</div><b>{found.last.kg} kg at {inr(found.last.rate)}</b></div>
            <button
              type="button"
              className="h-10 rounded-full border border-brand px-4 text-sm font-semibold text-brand"
              onClick={() => { setKg(String(found.last!.kg)); setRate(String(found.last!.rate)); }}
            >
              Repeat this
            </button>
          </div>
        )}

        <h2 className="mt-2 border-t border-line-soft pt-4 text-lg font-bold">Order</h2>
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
          <div>
            <label htmlFor="kg" className="mb-1.5 block text-[13px] font-medium text-muted">Peeled garlic (kg)</label>
            <input ref={kgRef} id="kg" name="kg" type="number" step="0.01" min="0" inputMode="decimal" className="inp" value={kgVal} onChange={(e) => setKg(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="rate" className="mb-1.5 block text-[13px] font-medium text-muted">Rate per kg (₹)</label>
            <input id="rate" name="rate" type="number" step="0.01" min="0" inputMode="decimal" className="inp" value={rate} onChange={(e) => setRate(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="deliveryCost" className="mb-1.5 block text-[13px] font-medium text-muted">Your delivery cost (₹)</label>
            <input id="deliveryCost" name="deliveryCost" type="number" step="1" min="0" inputMode="decimal" className="inp" value={deliveryCost} onChange={(e) => setDeliveryCost(e.target.value)} />
          </div>
          <div>
            <label htmlFor="deliveryCharge" className="mb-1.5 block text-[13px] font-medium text-muted">Delivery charged (₹)</label>
            <input id="deliveryCharge" name="deliveryCharge" type="number" step="1" min="0" inputMode="decimal" className="inp" value={deliveryCharge} onChange={(e) => setDeliveryCharge(e.target.value)} />
          </div>
          <div>
            <label htmlFor="date" className="mb-1.5 block text-[13px] font-medium text-muted">Order date</label>
            <input id="date" name="date" type="date" className="inp" defaultValue={props.today} />
          </div>
          <div>
            <label htmlFor="deliveryDate" className="mb-1.5 block text-[13px] font-medium text-muted">Delivery date</label>
            <input id="deliveryDate" name="deliveryDate" type="date" className="inp" defaultValue={props.tomorrow} />
          </div>
        </div>
        <p className="-mt-1 text-xs text-muted">Your delivery cost (petrol, auto, delivery boy) comes out of your profit.</p>
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-muted">Payment</span>
          <input type="hidden" name="payStatus" value={pay} />
          <div className="flex flex-wrap items-center gap-2">
            {[["paid", "Paid"], ["later", "Pay later"], ["part", "Part paid"]].map(([v, l]) => (
              <button type="button" key={v} className={chip(pay === v)} onClick={() => setPay(v)} aria-pressed={pay === v}>{l}</button>
            ))}
            {pay === "part" && (
              <input name="amountPaid" aria-label="Amount paid now" type="number" min="0" inputMode="decimal" className="inp !w-40" placeholder="Paid now ₹" value={paidAmt} onChange={(e) => setPaidAmt(e.target.value)} />
            )}
          </div>
        </div>
        <div>
          <label htmlFor="notes" className="mb-1.5 block text-[13px] font-medium text-muted">Note (optional)</label>
          <input id="notes" name="notes" className="inp" placeholder="e.g. deliver before 10 am" />
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:sticky lg:top-6">
        <div className="card">
          <h2 className="mb-2 text-lg font-bold">This order</h2>
          <Row label={`Customer pays${k ? ` (${k} × ${inr(r)})` : ""}`} value={<b>{inr(sale)}</b>} />
          {props.showProfit && (
            <>
              <Row label={`Garlic cost (${k || 0} × ${inr(costPerKg, 2)})`} value={`− ${inr(garlic)}`} muted />
              <Row label="Your delivery cost" value={`− ${inr(dCost)}`} muted />
              <div className="mt-1.5 flex items-center justify-between border-t border-line pt-3">
                <b>Your profit</b>
                <span className={`text-[28px] font-extrabold ${profit < 0 ? "text-loss" : "text-gain"}`}>{inr(profit)}</span>
              </div>
              {k > 0 && <div className="text-right text-[13px] text-muted">{inr(profit / k, 2)} per kg</div>}
              {k > 0 && r > 0 && r < minRate && (
                <div className="mt-3 rounded-lg bg-loss-soft px-3 py-2 text-sm text-[#7a1a12]">
                  You lose money at this rate. Go above <b>{inr(Math.ceil(minRate))} per kg</b>.
                </div>
              )}
              {k > 0 && r >= minRate && (
                <div className="mt-3 rounded-lg bg-[#faf8f3] px-3 py-2 text-sm text-ink-2">Lowest safe rate: {inr(Math.ceil(minRate))} per kg</div>
              )}
              {!props.hasPurchase && (
                <div className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm">Add a garlic purchase first so the app knows your garlic cost.</div>
              )}
            </>
          )}
          <Row label="Peeled stock after" value={<b className={after < 0 ? "text-loss" : ""}>{Math.round(props.peeledStock * 10) / 10} → {Math.round(after * 10) / 10} kg</b>} />
          {after < 0 && <p className="text-sm text-loss">Not enough peeled garlic. Peel more before delivery.</p>}
          <div className="mt-3">
            <SubmitButton>Save order</SubmitButton>
          </div>
          {state?.message && <p role="alert" className="mt-2 text-sm font-semibold text-loss">{state.message}</p>}
          <p className="mt-2 text-center text-xs text-muted">After saving you get the bill with a WhatsApp button.</p>
        </div>
      </div>
    </form>
  );
}

function Row({ label, value, muted }: { label: string; value: React.ReactNode; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-1.5 text-[15px] ${muted ? "text-muted" : ""}`}>
      <span>{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
