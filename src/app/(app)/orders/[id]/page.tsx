import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { customers, orders } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { orderTotals } from "@/lib/calc";
import { fullDate, longDay } from "@/lib/dates";
import { inr, prettyPhone, waLink } from "@/lib/format";
import { amountsOwed, currentCosts } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { QuickAction } from "@/components/action-form";
import { PrintButton } from "@/components/print-button";
import { Notice, PageHeader, btnOutline } from "@/components/ui";
import { EditCosts } from "./edit-costs";
import { deleteOrder, setDeliveryStatus } from "../../actions";

const STEPS = [
  ["to_pack", "To pack"],
  ["packed", "Packed"],
  ["out", "Out for delivery"],
  ["delivered", "Delivered"],
] as const;

export default async function BillPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const user = await requireUser();
  const owner = user.role === "owner";
  const { id } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const [row] = await db
    .select({ o: orders, c: customers })
    .from(orders)
    .innerJoin(customers, eq(orders.customerId, customers.id))
    .where(eq(orders.id, Number(id)));
  if (!row) notFound();
  const { o, c } = row;
  const s = await getSettings();
  const t = orderTotals(o);
  const usual = owner ? await currentCosts(s) : null;
  const costNote = o.costStatus === "estimate" ? "(estimate)" : o.costStatus === "final" ? "(final)" : "";
  const balance = Math.max(0, t.sale - o.amountPaid);
  const owesNow = (await amountsOwed()).get(c.id) ?? 0;

  const upi = s.upiId
    ? `upi://pay?pa=${encodeURIComponent(s.upiId)}&pn=${encodeURIComponent(s.businessName)}&am=${(balance || t.sale).toFixed(2)}&cu=INR&tn=${encodeURIComponent("Bill " + o.billNo)}`
    : "";
  const qrSvg = upi ? await QRCode.toString(upi, { type: "svg", margin: 1, width: 120, color: { dark: "#1a1f1c", light: "#ffffff" } }) : "";

  const firstName = c.name.split(" ")[0];
  const message = [
    `Namaste ${firstName} ji,`,
    `Thank you for your order with ${s.businessName}.`,
    ``,
    `Bill No. ${o.billNo} · ${fullDate(o.date)}`,
    `Peeled garlic: ${o.kg} kg × ${inr(o.rate)} = ${inr(o.kg * o.rate)}`,
    o.deliveryCharge ? `Delivery: ${inr(o.deliveryCharge)}` : ``,
    `Total: ${inr(t.sale)}`,
    balance > 0 ? `To pay: ${inr(balance)}${s.upiId ? ` (UPI: ${s.upiId})` : ""}` : `Fully paid. Thank you!`,
    `Delivery: ${longDay(o.deliveryDate)}`,
    s.billNote ? `\n${s.billNote}` : ``,
  ]
    .filter((l, i, a) => l !== "" || (a[i - 1] ?? "") !== "")
    .join("\n");

  return (
    <div>
      <div className="no-print">
        <PageHeader title={`Bill #${o.billNo} · ${c.name}`} back={{ href: "/orders", label: "Orders" }} />
        {sp.new && (
          <div className="mb-4">
            <Notice tone="green">
              <b>Order saved.</b> Send the bill to {firstName} with the WhatsApp button.
            </Notice>
          </div>
        )}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-5">
        <div className="print-sheet card flex max-w-[680px] flex-col gap-5 !p-6 sm:!p-9 lg:col-span-3">
          <div className="flex justify-between gap-4">
            <div>
              <div className="text-2xl font-bold text-brand">{s.businessName}</div>
              <div className="text-sm text-muted">
                Fresh peeled garlic{s.city ? ` · ${s.city}` : ""}
                {s.businessPhone && <><br />{prettyPhone(s.businessPhone)}</>}
                {s.upiId && <> · {s.upiId}</>}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-xl font-bold">BILL</div>
              <div className="text-sm text-muted">No. {o.billNo}<br />{fullDate(o.date)}</div>
            </div>
          </div>
          <div className="rounded-lg bg-ground px-4 py-3">
            <div className="text-[14px] text-muted">Bill to</div>
            <div className="font-bold">{c.name}</div>
            <div className="text-sm">{[c.address, prettyPhone(c.phone)].filter(Boolean).join(" · ")}</div>
          </div>
          <table className="tbl">
            <thead>
              <tr>
                <th style={{ width: "46%" }}>Item</th>
                <th className="r">Qty</th>
                <th className="r">Rate</th>
                <th className="r">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Peeled garlic</td>
                <td className="r">{o.kg} kg</td>
                <td className="r">{inr(o.rate)}</td>
                <td className="r">{inr(o.kg * o.rate)}</td>
              </tr>
              <tr>
                <td>Delivery</td>
                <td className="r">—</td>
                <td className="r">—</td>
                <td className="r">{o.deliveryCharge ? inr(o.deliveryCharge) : "Free"}</td>
              </tr>
            </tbody>
          </table>
          <div className="flex flex-wrap items-end justify-between gap-5">
            {qrSvg ? (
              <div className="flex items-center gap-3">
                <div className="h-[120px] w-[120px]" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                <div className="max-w-[160px] text-[14px] text-muted">Scan to pay {inr(balance || t.sale)} with any UPI app</div>
              </div>
            ) : (
              <div className="no-print text-[14px] text-muted">
                {owner ? <>Add your UPI ID in <Link href="/settings" className="underline">Settings</Link> to print a payment QR here.</> : null}
              </div>
            )}
            <div className="ml-auto w-full sm:w-[240px]">
              <div className="flex justify-between py-1"><span>Total</span><b className="text-[22px]">{inr(t.sale)}</b></div>
              <div className="flex justify-between py-1"><span>Paid</span><span>{inr(o.amountPaid)}</span></div>
              <div className={`flex justify-between py-1 font-bold ${balance > 0 ? "text-warn" : "text-gain"}`}>
                <span>Balance</span>
                <span>{balance > 0 ? inr(balance) : "₹0 · Fully paid"}</span>
              </div>
            </div>
          </div>
          {s.billNote && <div className="border-t border-dashed border-line-strong pt-4 text-center text-[14px] text-muted">{s.billNote}</div>}
        </div>

        <div className="no-print flex flex-col gap-4 lg:col-span-2">
          <div className="card flex flex-col gap-2.5">
            <h2 className="text-[19px] font-bold leading-snug">Send this bill</h2>
            <a href={waLink(c.phone, message)} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center rounded-xl bg-accent font-bold text-side hover:bg-accent-dark">
              Send on WhatsApp
            </a>
            <PrintButton className={btnOutline + " h-12 w-full"}>Download PDF / Print</PrintButton>
            <p className="text-[14px] text-muted">For PDF: in the print window choose &quot;Save as PDF&quot;.</p>
          </div>
          <div className="card">
            <h2 className="mb-2 text-[15px] font-bold">Message that goes with it</h2>
            <div className="whitespace-pre-line rounded-md bg-ground p-3 text-sm leading-relaxed">{message}</div>
          </div>
          <div className="card">
            <h2 className="mb-1 text-[15px] font-bold">Delivery · {longDay(o.deliveryDate)}</h2>
            <div className="pick mt-2">
              {STEPS.map(([v, l]) => (
                <QuickAction
                  key={v}
                  action={setDeliveryStatus}
                  hidden={{ id: o.id, status: v }}
                  className={o.deliveryStatus === v ? "!border-brand !bg-brand !text-white" : ""}
                >
                  {l}
                </QuickAction>
              ))}
            </div>
          </div>
          {owner && (
            <div className="card text-sm">
              <div className="flex justify-between py-1"><span>Garlic, {inr(o.garlicCostPerKg, 2)}/kg {o.garlicFixed ? "(typed by you)" : costNote}</span><span>{inr(t.garlic)}</span></div>
              <div className="flex justify-between py-1"><span>Labour, {inr(o.labourPerKg, 2)}/kg {o.labourFixed ? "(typed by you)" : costNote}</span><span>{inr(t.labour)}</span></div>
              <div className="flex justify-between py-1"><span>Packing, {inr(o.packingPerKg, 2)}/kg</span><span>{inr(t.packing)}</span></div>
              <div className="flex justify-between py-1"><span>Delivery, paid by you</span><span>{inr(o.deliveryCost)}</span></div>
              <div className="sum total mt-1">
                <span>Profit on this order</span>
                <span className={t.profit < 0 ? "text-loss" : ""}>{inr(t.profit)}</span>
              </div>
              {o.costStatus === "final" && <p className="mt-2 text-[14px] text-muted">This week is closed, so the order is locked.</p>}
              {owesNow > 0 && <p className="mt-2 text-warn">{c.name} owes you {inr(owesNow)} in total. <Link href="/dues" className="underline">Money to collect</Link></p>}
              {usual && o.costStatus !== "final" && (
                <EditCosts
                  id={o.id}
                  own={{
                    garlicCost: o.garlicFixed ? String(o.garlicCostPerKg) : "",
                    labourCost: o.labourFixed ? String(o.labourPerKg) : "",
                    packingCost: o.packingFixed ? String(o.packingPerKg) : "",
                  }}
                  usual={{ garlicCost: usual.garlic, labourCost: usual.labour, packingCost: o.packingFixed ? usual.packing : o.packingPerKg }}
                  deliveryCost={o.deliveryCost}
                />
              )}
              <div className="mt-3 flex justify-between">
                <Link href={`/customers/${c.id}`} className="font-semibold text-brand hover:underline">Customer history</Link>
                <QuickAction action={deleteOrder} hidden={{ id: o.id }} confirm="Delete this order? This can't be undone." className="font-semibold text-loss">
                  Delete order
                </QuickAction>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
