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
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {back && (
          <Link href={back.href} className="no-print mb-1 inline-block text-sm font-semibold text-brand">
            ‹ {back.label}
          </Link>
        )}
        <h1 className="text-[26px] font-extrabold leading-tight lg:text-[30px]">{title}</h1>
        {sub && <div className="mt-0.5 text-sm text-muted">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function CardTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-[17px] font-bold">{children}</h2>
      {right}
    </div>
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
  tone?: "plain" | "green" | "amber" | "red";
  valueClass?: string;
}) {
  const box =
    tone === "green"
      ? "bg-brand text-white border-brand"
      : tone === "amber"
        ? "bg-warn text-white border-warn"
        : tone === "red"
          ? "bg-loss-soft border-[#f2b8b0]"
          : "bg-white border-line";
  const subCls = tone === "green" ? "text-[#cfe8d9]" : tone === "amber" ? "text-white/90" : "text-muted";
  const labelCls = tone === "green" || tone === "amber" ? "text-white/90" : tone === "red" ? "text-[#7a1a12]" : "text-muted";
  return (
    <div className={`rounded-2xl border p-4 lg:p-5 ${box}`}>
      <div className={`text-[13px] ${labelCls}`}>{label}</div>
      <div className={`mt-1 text-[26px] font-extrabold leading-tight lg:text-[28px] ${valueClass}`}>{value}</div>
      {sub && <div className={`mt-0.5 text-[13px] ${subCls}`}>{sub}</div>}
    </div>
  );
}

export function StatGrid({ children }: { children: React.ReactNode }) {
  return <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">{children}</div>;
}

export function Money({ value, signed = false, decimals = 0 }: { value: number; signed?: boolean; decimals?: number }) {
  const cls = value < 0 ? "text-loss" : signed ? "text-gain" : "";
  return (
    <span className={`font-semibold ${cls}`}>
      {signed && value >= 0 ? "+" : ""}
      {inr(value, decimals)}
    </span>
  );
}

export function ChipLink({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={on ? "true" : undefined}
      className={`inline-flex h-9 items-center whitespace-nowrap rounded-full border px-4 text-sm font-medium ${
        on ? "border-brand bg-brand text-white" : "border-[#d9d4c7] bg-white text-ink hover:border-brand"
      }`}
    >
      {children}
    </Link>
  );
}

export function Notice({
  tone = "amber",
  children,
}: {
  tone?: "amber" | "red" | "green" | "plain";
  children: React.ReactNode;
}) {
  const cls =
    tone === "red"
      ? "bg-loss-soft border-[#f2b8b0] text-[#5a1610]"
      : tone === "green"
        ? "bg-brand-soft border-[#b7d9c3] text-[#173f2a]"
        : tone === "plain"
          ? "bg-white border-line text-ink-2"
          : "bg-warn-soft border-amber text-ink";
  return <div className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>{children}</div>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-[#cfc9b8] px-4 py-8 text-center text-sm text-muted">{children}</div>;
}

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-muted">
        {label}
      </label>
      {children}
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function TypeTag({ children }: { children: React.ReactNode }) {
  return <span className="rounded-md bg-[#eef0ec] px-2 py-0.5 text-xs font-semibold text-ink-2">{children}</span>;
}

export const btnPrimary =
  "inline-flex h-12 items-center justify-center rounded-xl bg-brand px-5 text-[15px] font-bold text-white hover:bg-brand-dark disabled:opacity-60";
export const btnOutline =
  "inline-flex h-11 items-center justify-center rounded-xl border border-brand bg-white px-4 text-sm font-semibold text-brand hover:bg-brand-soft";
export const btnSmall =
  "inline-flex h-9 items-center justify-center rounded-lg border border-[#d9d4c7] bg-white px-3 text-[13px] font-semibold text-ink hover:border-brand";
export const btnWhatsApp =
  "inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full bg-brand-soft px-3 text-[13px] font-semibold text-brand hover:bg-[#d4eadb]";
