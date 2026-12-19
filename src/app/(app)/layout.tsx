import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { amountsOwed } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const s = await getSettings();
  const owed = user.role === "owner" ? await amountsOwed() : new Map();
  const dueCount = [...owed.values()].filter((v) => v > 0).length;
  return (
    <Shell businessName={s.businessName} userName={user.name} role={user.role} dueCount={dueCount}>
      {children}
    </Shell>
  );
}
