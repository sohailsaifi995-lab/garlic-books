import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { LOGIN_REQUIRED } from "@/lib/access";
import { requireOwner } from "@/lib/auth";
import { inr } from "@/lib/format";
import { driveConfigured } from "@/lib/google";
import { getSettings, packingCost } from "@/lib/settings";
import { ActionForm, QuickAction, SubmitButton } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { Notice, PageHeader } from "@/components/ui";
import {
  addCustomerType,
  addStaff,
  backupNow,
  changePassword,
  deleteEverything,
  disconnectGoogle,
  removeCustomerType,
  removeUser,
  saveSettingsForm,
  setShowGraphs, toggleB2B,
} from "../actions";

function when(iso: string) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ drive?: string; why?: string; welcome?: string }> }) {
  const me = await requireOwner();
  const sp = await searchParams;
  const s = await getSettings();
  const db = await getDb();
  const people = await db.select({ id: users.id, name: users.name, login: users.login, role: users.role }).from(users).orderBy(asc(users.id));
  const g = s.google;
  const configured = driveConfigured();

  return (
    <div>
      <PageHeader title="Settings" sub="Change these once. Every screen uses them." />
      {sp.welcome && (
        <div className="mb-4">
          <Notice tone="green">
            <b>Welcome!</b> Check your costs below, connect Google Drive for daily backups, then add your first purchase on the Stock screen.
          </Notice>
        </div>
      )}

      <div className="grid items-start gap-4 lg:gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Section title="Costs per kg">
          <ActionForm action={saveSettingsForm} resetOnSuccess={false} className="flex flex-col">
            <Row name="packetSizeKg" label="Packet size" hint="kg of peeled garlic per packet" value={s.packetSizeKg} />
            <Row name="pouchCost" label="Panni / pouch per packet (₹)" value={s.pouchCost} />
            <Row name="stickerCost" label="Sticker / label per packet (₹)" value={s.stickerCost} />
            <Row name="labourPerKg" label="Labour per peeled kg (₹)" hint="usual rate, you can change it each time" value={s.labourPerKg} />
            <div className="flex min-h-[54px] items-center justify-between border-t border-line-soft font-bold">
              <span>Packing</span>
              <span>{inr(packingCost(s), 2)} / kg</span>
            </div>
            <SaveBtn />
          </ActionForm>
        </Section>

        <Section title="Usual values (filled in for you)">
          <ActionForm action={saveSettingsForm} resetOnSuccess={false} className="flex flex-col">
            <Row name="usualPrice" label="Usual selling price (₹/kg)" value={s.usualPrice} />
            <Row name="deliveryCostPerOrder" label="Delivery cost per order (₹)" hint="you pay it, free for the customer" value={s.deliveryCostPerOrder} />
            <Row name="mandiTaxPct" label="Mandi tax (%)" value={s.mandiTaxPct} />
            <Row name="transportPerKg" label="Transport per kg (₹)" value={s.transportPerKg} />
            <Row name="lossPct" label="Skin & waste loss (%)" hint="Starting guess until first closing" value={s.lossPct} />
            <Row name="peelRatioPct" label="Peeling ratio (%)" hint="Starting guess until first closing" value={s.peelRatioPct} />
            <Row name="targetMarginPct" label="Margin I want (%)" value={s.targetMarginPct} />
            <SaveBtn />
          </ActionForm>
        </Section>

        <Section title="Business & bills">
          <ActionForm action={saveSettingsForm} resetOnSuccess={false} className="flex flex-col">
            <Row name="businessName" label="Business name" value={s.businessName} text wide />
            <Row name="businessPhone" label="Your phone (on bills)" value={s.businessPhone} text wide />
            <Row name="city" label="City" value={s.city} text wide />
            <Row name="upiId" label="Your UPI ID" hint="Prints a pay QR on bills" value={s.upiId} text wide />
            <Row name="billNote" label="Line at bottom of bill" value={s.billNote} text wide />
            <SaveBtn />
          </ActionForm>
        </Section>

        <Section title="Alerts & money to collect">
          <ActionForm action={saveSettingsForm} resetOnSuccess={false} className="flex flex-col">
            <Row name="lowStockKg" label="Low stock alert (kg)" hint="Warn when stock is below" value={s.lowStockKg} />
            <Row name="dailyKg" label="Kg you sell a day" hint="For “stock lasts” days" value={s.dailyKg} />
            <Row name="coverDays" label="Keep stock for (days)" hint="For the buying plan" value={s.coverDays} />
            <Row name="reminderDays" label="Remind after (days)" hint="Payment waiting longer is marked" value={s.reminderDays} />
            <Row name="creditLimit" label="Warn if customer owes over (₹)" value={s.creditLimit} />
            <SaveBtn />
          </ActionForm>
          <div className="mt-3 flex min-h-[54px] items-center justify-between border-t border-line-soft">
            <div>Show graphs<small className="block text-[14px] text-muted">Turn off to hide all graphs</small></div>
            <QuickAction
              action={setShowGraphs}
              hidden={{ value: s.showGraphs ? "0" : "1" }}
              className={`relative h-[30px] w-[52px] rounded-full ${s.showGraphs ? "bg-brand" : "bg-line-strong"}`}
            >
              <span className="sr-only">{s.showGraphs ? "Graphs are on. Turn off" : "Graphs are off. Turn on"}</span>
              <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white transition-all ${s.showGraphs ? "left-[25px]" : "left-[3px]"}`} />
            </QuickAction>
          </div>
        </Section>

        <Section title="Customer types">
          <div className="mb-3 flex flex-wrap gap-2">
            {s.customerTypes.map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5 rounded-md bg-ground py-1.5 pl-3 pr-2 text-sm">
                {t}
                <QuickAction action={toggleB2B} hidden={{ type: t }} className={`rounded-sm px-2 text-[13px] font-bold ${s.b2bTypes.includes(t) ? "bg-brand text-white" : "bg-white text-muted"}`}>{s.b2bTypes.includes(t) ? "Business" : "Home"}</QuickAction>
                {s.customerTypes.length > 1 && (
                  <QuickAction action={removeCustomerType} hidden={{ type: t }} confirm={`Remove "${t}" from the list? Customers keep their type.`} className="px-1 text-muted">
                    <span aria-label={`Remove ${t}`}>×</span>
                  </QuickAction>
                )}
              </span>
            ))}
          </div>
          <ActionForm action={addCustomerType} className="flex gap-2">
            <input name="type" aria-label="New customer type" placeholder="e.g. Restaurant" className="inp" />
            <SubmitButton className="h-[46px] shrink-0 rounded-xl border border-brand bg-white px-4 text-sm font-bold text-brand">+ Add</SubmitButton>
          </ActionForm>
        </Section>

        {/* Google Drive */}
        <div className="card lg:col-span-2 xl:col-span-1" id="drive">
          <h2 className="mb-1 flex items-center gap-2 text-[19px] font-bold leading-snug">
            <Icon name="drive" size={20} /> Google Drive backup
          </h2>
          <p className="mb-3 text-sm text-muted">Every night at 11 pm, an Excel file with all your data is saved to a folder called “Garlic Books Backups” in your Drive.</p>
          {sp.drive === "connected" && (
            <div className="mb-3"><Notice tone={sp.why ? "amber" : "green"}>{sp.why ? <>Connected, but the first backup failed: {sp.why}</> : <>Connected. Your first backup is already in Drive.</>}</Notice></div>
          )}
          {sp.drive === "failed" && <div className="mb-3"><Notice tone="red">Could not connect. {sp.why ? sp.why : "Please try again."}</Notice></div>}
          {sp.drive === "cancelled" && <div className="mb-3"><Notice tone="plain">Connecting was cancelled.</Notice></div>}

          {!configured ? (
            <div className="flex flex-col gap-3">
            <Notice>
              Google sign-in isn&apos;t switched on for this app yet. It needs a one-time setup in Vercel: two keys called{" "}
              <code className="break-all rounded bg-white px-1">GOOGLE_CLIENT_ID</code> and{" "}
              <code className="break-all rounded bg-white px-1">GOOGLE_CLIENT_SECRET</code>. The steps are in the README file. Until then, use the Excel download below.
            </Notice>
            <a href="/api/backup/download" className="text-sm font-semibold text-brand hover:underline">Download an Excel backup now</a>
            </div>
          ) : g?.refreshToken ? (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl bg-brand-soft px-3.5 py-3 text-sm text-ink">
                Connected to <b>{g.email || "your Google account"}</b>
              </div>
              <div className="text-sm">
                <div className="flex justify-between py-1"><span className="text-muted">Last backup</span><span>{g.lastBackupAt ? when(g.lastBackupAt) : "Not yet"}</span></div>
                <div className="flex justify-between gap-3 py-1">
                  <span className="text-muted">Status</span>
                  <span className={`text-right ${g.lastBackupStatus === "ok" ? "font-semibold text-gain" : g.lastBackupStatus ? "text-loss" : ""}`}>
                    {g.lastBackupStatus === "ok" ? "Saved ✓" : g.lastBackupStatus || "—"}
                  </span>
                </div>
                {g.lastBackupFile && <div className="flex justify-between gap-3 py-1"><span className="text-muted">File</span><span className="truncate text-right">{g.lastBackupFile}</span></div>}
              </div>
              <ActionForm action={backupNow} resetOnSuccess={false} className="flex flex-col gap-2">
                <SubmitButton pendingText="Backing up…">Back up now</SubmitButton>
              </ActionForm>
              <div className="flex items-center justify-between text-sm">
                <a href="/api/backup/download" className="font-semibold text-brand hover:underline">Download Excel to this device</a>
                <QuickAction action={disconnectGoogle} confirm="Stop daily backups to this Google Drive?" className="text-muted underline">Disconnect</QuickAction>
              </div>
            </div>
          ) : (
            <form action="/api/google/connect" method="get" className="flex flex-col gap-3">
              <div>
                <label htmlFor="g-email" className="mb-1 block text-[14px] font-medium text-ink-2">Your Gmail address</label>
                <input id="g-email" name="email" type="email" className="inp" placeholder="you@gmail.com" required />
              </div>
              <button className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent font-bold text-side hover:bg-accent-dark">
                <Icon name="drive" size={20} /> Connect Google Drive
              </button>
              <p className="text-[14px] text-muted">Google will ask you to allow access. The app can only see the files it creates, nothing else in your Drive.</p>
              <a href="/api/backup/download" className="text-sm font-semibold text-brand hover:underline">Or download an Excel backup now</a>
            </form>
          )}
        </div>

        {LOGIN_REQUIRED && <Section title="People who use the app">
          {people.map((u) => (
            <div key={u.id} className="flex min-h-[54px] items-center justify-between gap-3 border-t border-line-soft first:border-t-0">
              <div>
                <b>{u.name}</b>{u.id === me.id && " (you)"}
                <small className="block text-[14px] text-muted">{u.role === "owner" ? "Owner · sees everything" : "Staff · orders, deliveries, stock, labour. No profit."} · {u.login}</small>
              </div>
              {u.id !== me.id && (
                <QuickAction action={removeUser} hidden={{ id: u.id }} confirm={`Remove ${u.name}? They won't be able to log in.`} className="text-sm text-muted underline">Remove</QuickAction>
              )}
            </div>
          ))}
          <details className="mt-2 border-t border-line-soft pt-3">
            <summary className="cursor-pointer font-semibold text-brand hover:underline">+ Add a person</summary>
            <ActionForm action={addStaff} className="mt-3 flex flex-col gap-2.5">
              <input name="name" aria-label="Name" placeholder="Name" className="inp" required />
              <input name="login" aria-label="Phone or email to log in" placeholder="Phone or email (to log in)" className="inp" required />
              <input name="password" type="password" aria-label="Password" placeholder="Password (6+ characters)" className="inp" required />
              <select name="role" aria-label="Role" className="inp" defaultValue="staff">
                <option value="staff">Staff (no profit numbers)</option>
                <option value="owner">Owner (sees everything)</option>
              </select>
              <SubmitButton>Add person</SubmitButton>
            </ActionForm>
          </details>
          <details className="mt-2 border-t border-line-soft pt-3">
            <summary className="cursor-pointer font-semibold text-brand hover:underline">Change my password</summary>
            <ActionForm action={changePassword} className="mt-3 flex flex-col gap-2.5">
              <input name="current" type="password" aria-label="Current password" placeholder="Current password" className="inp" required />
              <input name="next" type="password" aria-label="New password" placeholder="New password" className="inp" required />
              <SubmitButton>Change password</SubmitButton>
            </ActionForm>
          </details>
        </Section>}

        <Section title="Start fresh">
          <p className="text-[15px] text-muted">Deletes every customer, order, payment, purchase, peeling entry, worker, closing, expense, mandi rate and cash entry. Your settings stay.</p>
          <a href="/api/backup/download" className="mt-3 inline-flex h-11 items-center font-semibold text-brand hover:underline">Download an Excel backup first</a>
          <details className="mt-1 border-t border-line-soft pt-3">
            <summary className="cursor-pointer font-semibold text-loss hover:underline">Delete all entries</summary>
            <ActionForm action={deleteEverything} className="mt-3 flex flex-col gap-3">
              <p className="rounded-md bg-loss-soft px-3.5 py-3 text-[15px] text-loss">This can&apos;t be undone. The Excel backup can&apos;t be loaded back into the app.</p>
              <div>
                <label htmlFor="word" className="mb-1 block text-[14px] font-medium text-ink-2">Type DELETE to confirm</label>
                <input id="word" name="word" className="inp" autoComplete="off" autoCapitalize="characters" required />
              </div>
              <SubmitButton pendingText="Deleting…" className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-loss px-5 text-[16px] font-bold text-white disabled:opacity-60">Delete all entries for good</SubmitButton>
            </ActionForm>
          </details>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card">
      <h2 className="mb-2 text-[19px] font-bold leading-snug">{title}</h2>
      {children}
    </div>
  );
}

function Row({ name, label, hint, value, text, wide }: { name: string; label: string; hint?: string; value: string | number; text?: boolean; wide?: boolean }) {
  return (
    <div className="flex min-h-[54px] items-center justify-between gap-3 border-t border-line-soft py-1.5 first:border-t-0">
      <label htmlFor={"s-" + name} className="text-[15px]">
        {label}
        {hint && <small className="block text-[14px] text-muted">{hint}</small>}
      </label>
      <input
        id={"s-" + name}
        name={name}
        defaultValue={value}
        type={text ? "text" : "number"}
        step="any"
        inputMode={text ? "text" : "decimal"}
        className={`inp !h-[42px] ${wide ? "!w-[190px]" : "!w-[110px] text-right"}`}
      />
    </div>
  );
}

function SaveBtn() {
  return (
    <div className="mt-3">
      <SubmitButton className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-brand bg-white text-sm font-bold text-brand hover:bg-brand-soft">
        Save
      </SubmitButton>
    </div>
  );
}
