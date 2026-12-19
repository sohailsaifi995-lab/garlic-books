import Link from 'next/link';
import { logout } from '@/app/actions';

const links = [
  { href: '/stock', t: 'Stock & mandi purchases', d: 'Raw garlic bought, stock left, cost per kg' },
  { href: '/expenses', t: 'Expenses', d: 'Rent, electricity, salaries' },
  { href: '/calculator', t: 'Price calculator', d: 'What price makes profit?' },
  { href: '/settings', t: 'Settings & import', d: 'Packaging, labour, import / export data' },
];
export default function More() {
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold mb-2">More</h1>
      {links.map((l) => (
        <Link key={l.href} href={l.href} className="card p-4 block hover:bg-stone-50">
          <div className="font-semibold">{l.t}</div><div className="text-sm text-stone-500">{l.d}</div>
        </Link>
      ))}
      <form action={logout}><button className="btn-ghost w-full">Log out</button></form>
    </div>
  );
}
