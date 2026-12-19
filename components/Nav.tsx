'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const items = [
  { href: '/', label: 'Dashboard', icon: 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10' },
  { href: '/orders', label: 'Orders', icon: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6' },
  { href: '/orders/new', label: 'New sale', icon: 'M12 5v14M5 12h14', primary: true },
  { href: '/customers', label: 'Parties', icon: 'M16 11a4 4 0 1 0-8 0M4 21c0-4 4-6 8-6s8 2 8 6' },
  { href: '/more', label: 'More', icon: 'M5 12h.01M12 12h.01M19 12h.01' },
];
const desktopExtra = [
  { href: '/stock', label: 'Stock & Purchases' },
  { href: '/expenses', label: 'Expenses' },
  { href: '/calculator', label: 'Price Calculator' },
  { href: '/settings', label: 'Settings' },
];

export default function Nav() {
  const path = usePathname();
  const active = (h: string) => (h === '/' ? path === '/' : path === h || (path.startsWith(h + '/') && !(h === '/orders' && path === '/orders/new')));
  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-60 flex-col bg-brand-900 text-white p-4 gap-1">
        <div className="flex items-center gap-2 px-2 py-3 mb-4">
          <img src="/icon.svg" alt="" className="w-8 h-8" />
          <div>
            <div className="font-bold leading-tight">Garlic Books</div>
            <div className="text-xs text-white/60">Peeled garlic business</div>
          </div>
        </div>
        {[...items.filter((i) => i.href !== '/more'), ...desktopExtra].map((i) => (
          <Link key={i.href} href={i.href}
            className={`rounded-xl px-3 py-2.5 text-sm font-medium ${active(i.href) ? 'bg-white text-brand-900' : 'text-white/80 hover:bg-white/10'} ${'primary' in i && i.primary ? 'ring-1 ring-white/30' : ''}`}>
            {'primary' in i && i.primary ? '＋ ' : ''}{i.label}
          </Link>
        ))}
      </aside>
      {/* Mobile bottom bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-stone-200 grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className="flex flex-col items-center justify-center py-2 text-[11px] font-medium">
            {i.primary ? (
              <span className="-mt-6 w-14 h-14 rounded-full bg-brand-600 text-white grid place-items-center shadow-lg">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d={i.icon} /></svg>
              </span>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                className={active(i.href) ? 'text-brand-600' : 'text-stone-400'}><path d={i.icon} /></svg>
            )}
            <span className={active(i.href) ? 'text-brand-600' : 'text-stone-500'}>{i.label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
