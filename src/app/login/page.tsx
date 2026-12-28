import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { login, setupOwner } from "./actions";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(users);
  const firstRun = Number(n) === 0;
  const s = await getSettings();

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <div className="relative flex shrink-0 items-end overflow-hidden bg-side px-6 pb-8 pt-10 text-white sm:px-12 lg:w-[46%] lg:p-14">
        <Icon name="bulb" size={520} className="absolute -right-24 -top-20 text-side-2 lg:-right-20 lg:top-[8%] lg:h-[640px] lg:w-[640px]" />
        <div className="relative max-w-[440px]">
          <h1 className="text-[36px] font-extrabold leading-[1.05] lg:text-[56px]">{firstRun ? "Garlic Books" : s.businessName}</h1>
          <p className="mt-3 text-[17px] text-side-text lg:text-[19px]">Orders, garlic and cash in one place.</p>
        </div>
      </div>
      <div className="flex flex-1 items-start justify-center px-4 py-8 lg:items-center">
      <div className="w-full max-w-[420px]">
        <h2 className="text-[24px] font-bold">{firstRun ? "Create your owner account" : "Log in to open your books"}</h2>
        <p className="mb-5 mt-1 text-muted">{firstRun ? "You only do this once." : "The same login works on your laptop and your phone."}</p>
        <div className="card">
          {firstRun ? (
            <ActionForm action={setupOwner} className="flex flex-col gap-4" resetOnSuccess={false}>
              <Input label="Your name" name="name" autoComplete="name" />
              <Input label="Business name" name="business" defaultValue="Garlic Books" />
              <Input label="Phone number or email (to log in)" name="login" autoComplete="username" />
              <Input label="Password (6+ characters)" name="password" type="password" autoComplete="new-password" />
              <SubmitButton>Create account</SubmitButton>
            </ActionForm>
          ) : (
            <ActionForm action={login} className="flex flex-col gap-4" resetOnSuccess={false}>
              <Input label="Phone number or email" name="login" autoComplete="username" />
              <Input label="Password" name="password" type="password" autoComplete="current-password" />
              <SubmitButton pendingText="Checking…">Log in</SubmitButton>
            </ActionForm>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

function Input({
  label,
  name,
  type = "text",
  defaultValue,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  autoComplete?: string;
}) {
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-[14px] font-medium text-ink-2">
        {label}
      </label>
      <input id={name} name={name} type={type} required={name !== "business"} defaultValue={defaultValue} autoComplete={autoComplete} className="inp" />
    </div>
  );
}
