import Link from "next/link";
import { inr } from "@/lib/format";

export function PageHeader({
  title,
  sub,
  right,
  back,
}: {
  title: string;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        {back && (
          <Link href={back.href} className="no-print mb-1 inline-block text-[15px] font-medium text-brand hover:underline">
            ‹ {back.label}
          </Link>
        )}
        <h1 className="text-[30px] font-bold leading-[1.1] lg:text-[36px]">{title}</h1>
        {sub && <div className="mt-1 text-[15px] text-muted">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

export function Section({ title, note, right, children, className = "", id }: { title: string; note?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`card ${className}`}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-[19px] font-bold leading-snug">{title}</h2>
        {right}
      </div>
      {note && <p className="-mt-1 mb-3 text-[15px] text-muted">{note}</p>}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = "plain",
  valueClass = "",
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "plain" | "red";
  valueClass?: string;
}) {
  return (
    <div>
      <div className="text-[14px] leading-snug text-muted">{label}</div>
      <div className={`mt-1 text-[27px] font-bold leading-none lg:text-[32px] ${tone === "red" ? "text-loss" : ""} ${valueClass}`}>{value}</div>
      {sub && <div className="mt-1.5 text-[14px] leading-snug text-muted">{sub}</div>}
    </div>
  );
}

/** One line of a statement. */
export function Sum({ label, value, sign, total, bad, note }: { label: React.ReactNode; value: number | string; sign?: "+" | "−"; total?: boolean; bad?: boolean; note?: React.ReactNode }) {
  const red = bad ?? (typeof value === "number" && value < 0);
  return (
    <div className={`sum ${total ? "total" : ""}`}>
      <span>
        {label}
        {note && <span className="block text-[14px] font-normal leading-snug text-muted">{note}</span>}
      </span>
      <span className={`whitespace-nowrap ${red ? "text-loss" : ""}`}>
        {sign && <span className="text-muted">{sign} </span>}
        {typeof value === "number" ? inr(value) : value}
      </span>
    </div>
  );
}

export function ChipLink({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} scroll={false} aria-current={on ? "true" : undefined}>
      {children}
    </Link>
  );
}

export function Notice({ tone = "amber", children }: { tone?: "amber" | "red" | "green" | "plain"; children: React.ReactNode }) {
  const cls = tone === "red" ? "border-loss" : tone === "amber" ? "border-warn" : "border-ink";
  return <div className={`border-l-[3px] py-0.5 pl-3 text-[15px] ${cls}`}>{children}</div>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="py-4 text-[15px] text-muted">{children}</div>;
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: React.ReactNode; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-[14px] font-medium text-ink-2">
        {label}
      </label>
      {children}
      {hint && <div className="mt-1 text-[13px] text-muted">{hint}</div>}
    </div>
  );
}

export function TypeTag({ children }: { children: React.ReactNode }) {
  return <span className="text-[14px] text-muted">{children}</span>;
}

export const btnPrimary =
  "inline-flex h-11 items-center justify-center rounded-md bg-brand px-5 text-[16px] font-semibold text-white hover:bg-brand-dark disabled:opacity-60";
export const btnOutline =
  "inline-flex h-11 items-center justify-center rounded-md border border-brand bg-white px-4 text-[15px] font-semibold text-brand hover:bg-brand-soft";
export const btnSmall =
  "inline-flex h-10 items-center justify-center rounded-md border border-line-strong bg-white px-3 text-[15px] font-medium text-ink hover:bg-brand-soft";
export const btnWhatsApp =
  "inline-flex h-9 items-center justify-center whitespace-nowrap rounded-md border border-line-strong bg-white px-3 text-[14px] font-semibold text-brand hover:bg-brand-soft";
