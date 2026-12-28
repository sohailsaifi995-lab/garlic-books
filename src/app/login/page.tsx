import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { login, setupOwner } from "./actions";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(users);
  const firstRun = Number(n) === 0;
  const s = await getSettings();

  return (
    <div className="flex min-h-dvh">
      <div className="spine w-5 shrink-0 sm:w-12" aria-hidden="true" />
      <div className="flex flex-1 items-start px-6 pt-[14vh] sm:px-16 lg:px-28">
      <div className="w-full max-w-[400px] pb-10">
        <h1 className="text-[38px] font-bold leading-[1.05]">{firstRun ? "Garlic Books" : s.businessName}</h1>
        <p className="mb-7 mt-2 text-muted">{firstRun ? "Create your owner account. You only do this once." : "Log in to open your books."}</p>
        <div className="card !pt-5">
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
        <p className="mt-4 text-[14px] text-muted">Same login works on your laptop and your phone.</p>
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
