import { requireUser } from "@/lib/auth";
import { addDays, todayIST } from "@/lib/dates";
import { currentCosts, stockLevels } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { OrderForm } from "./order-form";

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ phone?: string }> }) {
  const user = await requireUser();
  const { phone = "" } = await searchParams;
  const s = await getSettings();
  const costs = await currentCosts(s);
  const stock = await stockLevels();
  const today = todayIST();
  return (
    <div>
      <PageHeader title="New order" back={{ href: "/orders", label: "Orders" }} sub="Type the phone number first. Old customers fill in by themselves." />
      <OrderForm
        types={s.customerTypes}
        lots={user.role === "owner" ? costs.lots : []}
        packing={costs.packing}
        packingMissing={costs.packingMissing}
        labour={costs.labour}
        peeledStock={stock.peeled}
        usualPrice={s.usualPrice}
        deliveryCost={s.deliveryCostPerOrder}
        marginPct={s.targetMarginPct}
        closedTo={costs.closedTo}
        creditLimit={s.creditLimit}
        today={today}
        tomorrow={addDays(today, 1)}
        prefillPhone={phone}
        showProfit={user.role === "owner"}
        hasPurchase={costs.hasPurchase}
      />
    </div>
  );
}
