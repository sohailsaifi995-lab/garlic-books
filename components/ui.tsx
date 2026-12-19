import Link from 'next/link';
import { inr } from '@/lib/format';
import { PERIODS, type Period } from '@/lib/data';

export function Money({ value, className = '', bold = false }: { value: number; className?: string; bold?: boolean }) {
  return <span className={`${value < -0.5 ? 'neg' : value > 0.5 ? 'pos' : ''} ${bold ? 'font-bold' : ''} ${className}`}>{inr(value)}</span>;
}

export function PageHeader({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-4">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {sub && <p className="text-sm text-stone-500 mt-0.5">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: 'pos' | 'neg' }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</div>
      <div className={`text-2xl font-bold mt-1 ${tone ?? ''}`}>{value}</div>
      {hint && <div className="text-xs text-stone-500 mt-1">{hint}</div>}
    </div>
  );
}

export function Row({ label, value, strong, hint }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; hint?: string }) {
  return (
    <div className={`flex items-start justify-between gap-4 py-2 ${strong ? 'font-bold border-t border-stone-200 mt-1 pt-3' : ''}`}>
      <div>
        <div>{label}</div>
        {hint && <div className="text-xs text-stone-500 font-normal">{hint}</div>}
      </div>
      <div className="text-right tabular-nums whitespace-nowrap">{value}</div>
    </div>
  );
}

export function PeriodTabs({ current, base = '/' }: { current: Period; base?: string }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
      {PERIODS.map((p) => (
        <Link key={p.key} href={`${base}?p=${p.key}`}
          className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium border ${current === p.key ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-stone-600 border-stone-200'}`}>
          {p.label}
        </Link>
      ))}
    </div>
  );
}

export function Badge({ children, tone = 'gray' }: { children: React.ReactNode; tone?: 'green' | 'red' | 'amber' | 'gray' | 'blue' }) {
  const c = { green: 'bg-emerald-50 text-emerald-700', red: 'bg-red-50 text-red-700', amber: 'bg-amber-50 text-amber-800', gray: 'bg-stone-100 text-stone-600', blue: 'bg-sky-50 text-sky-700' }[tone];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${c}`}>{children}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card p-8 text-center text-stone-500">{children}</div>;
}

export function Minus({ value }: { value: number }) {
  return Math.abs(value) < 0.5 ? <span className="text-stone-400">₹0</span> : <span className="neg">−{inr(value)}</span>;
}
