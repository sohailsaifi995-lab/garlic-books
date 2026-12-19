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
    <div className="flex min-h-dvh items-center justify-center bg-ground px-4 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" width={56} height={56} className="rounded-2xl" />
          </div>
          <h1 className="text-2xl font-extrabold">{firstRun ? "Welcome to Garlic Books" : s.businessName}</h1>
          <p className="mt-1 text-sm text-muted">
            {firstRun ? "Create your owner account. You only do this once." : "Log in to continue"}
          </p>
        </div>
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
        <p className="mt-4 text-center text-xs text-muted">Same login works on your laptop and your phone.</p>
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
      <label htmlFor={name} className="mb-1.5 block text-[13px] font-medium text-muted">
        {label}
      </label>
      <input id={name} name={name} type={type} required={name !== "business"} defaultValue={defaultValue} autoComplete={autoComplete} className="inp" />
    </div>
  );
}
