import Link from "next/link";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { customers, orders } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { orderTotals } from "@/lib/calc";
import { addDays, longDay, shortDate, startOfWeek, todayIST } from "@/lib/dates";
import { inr, kg, prettyPhone, waShare } from "@/lib/format";
import { currentCosts, stockLevels } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { QuickAction } from "@/components/action-form";
import { ChipLink, Empty, PageHeader, Stat, TypeTag, btnSmall } from "@/components/ui";
import { setDeliveryStatus } from "../actions";

const NEXT: Record<string, { label: string; next: string; cls: string }> = {
  to_pack: { label: "To pack · tap when packed", next: "packed", cls: "border-accent bg-accent text-side hover:bg-accent-dark" },
  packed: { label: "Packed · tap when out", next: "out", cls: "border-accent bg-accent text-side hover:bg-accent-dark" },
  out: { label: "Out for delivery · tap when done", next: "delivered", cls: "border-brand bg-brand text-white" },
  delivered: { label: "Delivered (tap to undo)", next: "to_pack", cls: "border-line bg-white text-muted" },
};
const PAY: Record<string, string> = { paid: "Paid", later: "Pay later", part: "Part paid" };

export default async function DeliveriesPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  await requireUser();
  const { d = "tomorrow" } = await searchParams;
  const today = todayIST();
  const [from, to, label] =
    d === "today"
      ? [today, today, "Today, " + longDay(today)]
      : d === "week"
        ? [startOfWeek(today), addDays(startOfWeek(today), 6), "This week"]
        : d === "late"
          ? ["2000-01-01", addDays(today, -1), "Not delivered from earlier days"]
          : [addDays(today, 1), addDays(today, 1), "Tomorrow, " + longDay(addDays(today, 1))];
  const db = await getDb();
  const base = and(gte(orders.deliveryDate, from), lte(orders.deliveryDate, to));
  const rows = await db
    .select({ o: orders, c: customers })
    .from(orders)
    .innerJoin(customers, eq(orders.customerId, customers.id))
    .where(d === "late" ? and(base, sql`${orders.deliveryStatus} <> 'delivered'`) : base)
    .orderBy(asc(orders.deliveryDate), asc(orders.id));
  const [late] = await db
    .select({ n: sql<number>`count(*)` })
    .from(orders)
    .where(and(lte(orders.deliveryDate, addDays(today, -1)), sql`${orders.deliveryStatus} <> 'delivered'`));
  const s = await getSettings();
  const stock = await stockLevels();
  const costs = await currentCosts(s);
  const pending = rows.filter((r) => r.o.deliveryStatus === "to_pack");
  const pendingKg = pending.reduce((a, r) => a + r.o.kg, 0);
  const totalKg = rows.reduce((a, r) => a + r.o.kg, 0);
  const done = rows.filter((r) => r.o.deliveryStatus === "delivered").length;
  // Stock already counts every order as sold, so "short" means stock went below zero.
  const short = Math.max(0, -stock.peeled);
  const packets = rows.reduce((a, r) => a + Math.ceil(r.o.kg / (s.packetSizeKg || 1)), 0);

  const listText = [
    `Deliveries · ${label}`,
    ...rows
      .filter((r) => r.o.deliveryStatus !== "delivered")
      .map((r, i) => {
        const t = orderTotals(r.o);
        const collect = Math.max(0, t.sale - r.o.amountPaid);
        return `${i + 1}. ${r.c.name} – ${r.o.kg} kg\n   ${r.c.address || "(no address)"}\n   ${prettyPhone(r.c.phone)}${collect > 0 ? `\n   Collect ${inr(collect)}` : ""}`;
      }),
  ].join("\n\n");

  return (
    <div>
      <PageHeader
        title="Deliveries"
        sub={label}
        right={
          <div className="pick">
            <ChipLink href="/deliveries?d=today" on={d === "today"}>Today</ChipLink>
            <ChipLink href="/deliveries?d=tomorrow" on={d === "tomorrow"}>Tomorrow</ChipLink>
            <ChipLink href="/deliveries?d=week" on={d === "week"}>This week</ChipLink>
            {Number(late.n) > 0 && <ChipLink href="/deliveries?d=late" on={d === "late"}>Missed {Number(late.n)}</ChipLink>}
          </div>
        }
      />
      <div className="figures">
        <Stat label="Garlic to deliver" value={kg(totalKg)} sub={`${rows.length} order${rows.length === 1 ? "" : "s"} · ${packets} packets`} />
        <Stat label="Peeled stock now" value={kg(Math.max(0, stock.peeled))} sub={`Raw: ${kg(stock.raw)}`} />
        {short > 0 ? (
          <Stat tone="red" label="Short" value={kg(short)} valueClass="text-loss" sub={`Give about ${kg(Math.ceil(short / (costs.ratioPct / 100)))} raw`} />
        ) : (
          <Stat label="Still to pack" value={kg(pendingKg)} sub={`${pending.length} order${pending.length === 1 ? "" : "s"}`} />
        )}
        <Stat label="Delivered" value={`${done} of ${rows.length}`} sub="Tap the status to move it on" />
      </div>

      <div className="grid items-start gap-4 lg:gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-3 lg:col-span-2">
          {rows.length === 0 && <Empty>No deliveries for this day. New orders show up here by their delivery date.</Empty>}
          {rows.map(({ o, c }, i) => {
            const st = NEXT[o.deliveryStatus] ?? NEXT.to_pack;
            const t = orderTotals(o);
            const collect = Math.max(0, t.sale - o.amountPaid);
            return (
              <div key={o.id} className="card flex flex-col gap-4">
                <div className="flex items-start gap-3">
                  <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-soft font-bold text-brand sm:flex">{i + 1}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">
                      {c.name} <TypeTag>{c.type}</TypeTag>
                    </div>
                    <div className="text-sm text-ink-2">{c.address || "No address saved"}</div>
                    <div className="text-[14px] text-muted">
                      {prettyPhone(c.phone)} · {PAY[o.payStatus]}
                      {collect > 0 && <b className="text-warn"> · collect {inr(collect)}</b>}
                      {d === "week" || d === "late" ? ` · ${shortDate(o.deliveryDate)}` : ""}
                    </div>
                    {o.notes && <div className="text-[14px] text-ink-2">Note: {o.notes}</div>}
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xl font-bold">{o.kg} kg</div>
                    <div className="text-[14px] text-muted">{inr(t.sale)}</div>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <QuickAction action={setDeliveryStatus} hidden={{ id: o.id, status: st.next }} className={`h-11 w-full rounded-xl border-[1.5px] px-3 text-sm font-bold sm:w-auto sm:min-w-[240px] ${st.cls}`}>
                    {st.label}
                  </QuickAction>
                  <div className="grid grid-cols-3 gap-2 sm:flex">
                    <a href={`tel:${c.phone}`} className={btnSmall + " h-11"}>Call</a>
                    <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address || c.name)}`} target="_blank" rel="noopener noreferrer" className={btnSmall + " h-11"}>Map</a>
                    <Link href={`/orders/${o.id}`} className={btnSmall + " h-11"}>Bill</Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-col gap-4 lg:gap-5">
          <div className="card">
            <h2 className="mb-2 text-[19px] font-bold leading-snug">Packing list</h2>
            <div className="flex justify-between border-b border-line-soft py-2.5"><span>{s.packetSizeKg} kg packets</span><b>{packets}</b></div>
            <div className="flex justify-between border-b border-line-soft py-2.5"><span>Pouches needed</span><b>{packets}</b></div>
            <div className="flex justify-between py-2.5"><span>Stickers needed</span><b>{packets}</b></div>
          </div>
          <div className="card">
            <h2 className="text-[19px] font-bold leading-snug">Send to delivery boy</h2>
            <p className="mb-3 mt-1 text-sm text-muted">One WhatsApp message with every address, kg, phone number and cash to collect.</p>
            <a href={waShare(listText)} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-accent font-bold text-side hover:bg-accent-dark">
              Share list on WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
