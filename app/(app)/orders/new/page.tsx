import { getCosts, getCustomers, getOrders, todayIST } from '@/lib/data';
import { PageHeader } from '@/components/ui';
import OrderForm from '@/components/OrderForm';

export default async function NewOrder({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const sp = await searchParams;
  const [customers, costs, orders] = await Promise.all([getCustomers(), getCosts(), getOrders()]);
  const kgSum = orders.reduce((a, o) => a + o.kg, 0);
  const dSum = orders.reduce((a, o) => a + o.delivery_cost, 0);
  const pre = customers.find((c) => String(c.id) === sp.customer);
  return (
    <div>
      <PageHeader title="New sale" sub={`Current cost: ₹${costs.productCostPerKg.toFixed(2)} per kg (garlic + packing + labour)`} />
      <OrderForm customers={customers} costPerKg={costs.productCostPerKg} rawPerKg={costs.rawPerPeeledKg}
        avgDeliveryCostPerKg={kgSum ? dSum / kgSum : 0} init={{ date: todayIST(), customer_name: pre?.name ?? '' }} />
    </div>
  );
}
