import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { purchases } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { endOfMonth, startOfMonth, todayIST } from "@/lib/dates";
import { currentCosts, ensureRecurringExpenses, expensesBetween, profitBetween } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { Calculator } from "./calculator";

export default async function CalculatorPage() {
  await requireOwner();
  await ensureRecurringExpenses();
  const s = await getSettings();
  const costs = await currentCosts(s);
  const today = todayIST();
  const fixed = (await expensesBetween(startOfMonth(today), endOfMonth(today))).reduce((a, e) => a + e.amount, 0);
  const month = await profitBetween(startOfMonth(today), endOfMonth(today));
  const db = await getDb();
  const [last] = await db.select().from(purchases).orderBy(desc(purchases.date), desc(purchases.id)).limit(1);
  const delPerKg = month.kg > 0 ? month.delivery / month.kg : 2;
  const r = (x: number) => String(Math.round(x * 100) / 100);
  return (
    <div>
      <PageHeader title="Calculator" sub="Try any numbers. Nothing here is saved, so play freely." />
      <Calculator
        defaults={{
          rate: r(last?.rate ?? 99),
          tax: r(s.mandiTaxPct),
          tr: r(s.transportPerKg),
          waste: r(costs.lossPct),
          sell: r(s.usualPrice),
          margin: r(s.targetMarginPct),
          pack: r(costs.packing + costs.labour),
          del: r(delPerKg),
          fixed: r(fixed || 10600),
          monthKg: r(month.kg || 400),
        }}
      />
    </div>
  );
}
