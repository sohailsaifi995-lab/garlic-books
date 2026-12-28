"use client";

import { LOGIN_REQUIRED } from "@/lib/access";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icons";

type Item = { label: string; href: string; icon: string; ownerOnly?: boolean };

// In the order the day goes: sell, handle garlic, look at money.
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Selling",
    items: [
      { label: "Home", href: "/", icon: "home", ownerOnly: true },
      { label: "Orders", href: "/orders", icon: "orders" },
      { label: "Deliveries", href: "/deliveries", icon: "deliveries" },
      { label: "Customers", href: "/customers", icon: "customers" },
    ],
  },
  {
    title: "Garlic",
    items: [
      { label: "Stock and peeling", href: "/stock", icon: "stock" },
      { label: "Weekly closing", href: "/closing", icon: "closing", ownerOnly: true },
      { label: "Labour", href: "/labour", icon: "labour" },
      { label: "Mandi rates", href: "/mandi", icon: "mandi", ownerOnly: true },
    ],
  },
  {
    title: "Money",
    items: [
      { label: "Cash flow", href: "/cash", icon: "dues", ownerOnly: true },
      { label: "Money to collect", href: "/dues", icon: "phone", ownerOnly: true },
      { label: "Expenses", href: "/expenses", icon: "expenses", ownerOnly: true },
      { label: "Profit", href: "/profit", icon: "profit", ownerOnly: true },
      { label: "Business health", href: "/health", icon: "health", ownerOnly: true },
    ],
  },
  {
    title: "Other",
    items: [
      { label: "Price calculator", href: "/calculator", icon: "calculator", ownerOnly: true },
      { label: "Settings", href: "/settings", icon: "settings", ownerOnly: true },
    ],
  },
];

function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  return path === href || path.startsWith(href + "/");
}

export function Shell({
  children,
  businessName,
  userName,
  role,
  dueCount,
}: {
  children: React.ReactNode;
  businessName: string;
  userName: string;
  role: "owner" | "staff";
  dueCount: number;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const owner = role === "owner";
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => owner || !i.ownerOnly) })).filter((g) => g.items.length);

  const ordering = path === "/orders/new";
  const menu = (
    <>
      <div className="flex items-center gap-2.5 pb-4 pr-10 lg:pr-0">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white text-brand"><Icon name="bulb" size={26} /></span>
        <span className="text-[18px] font-bold leading-tight">{businessName}</span>
      </div>
      <Link href="/orders/new" onClick={() => setOpen(false)} className="press mb-3 flex h-12 shrink-0 items-center justify-center gap-2 rounded-md bg-accent text-[16px] font-bold text-side hover:bg-accent-dark">
        <Icon name="plus" size={20} /> New order
      </Link>
      <nav aria-label="Main menu" className="flex flex-col gap-3">
        {groups.map((g) => (
          <div key={g.title}>
            <div className="px-3 pb-1 text-[14px] text-side-text">{g.title}</div>
            {g.items.map((i) => {
              const on = isActive(path, i.href);
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={() => setOpen(false)}
                  aria-current={on ? "page" : undefined}
                  className={`flex h-11 items-center gap-3 rounded-md px-3 text-[16px] lg:h-[34px] ${on ? "bg-white font-bold text-side" : "text-white hover:bg-side-2"}`}
                >
                  <Icon name={i.icon} size={19} className={on ? "text-brand" : "text-side-text"} />
                  <span className="flex-1">{i.label}</span>
                  {i.href === "/dues" && dueCount > 0 && <span className={`rounded-sm px-1.5 text-[14px] font-bold ${on ? "bg-brand text-white" : "bg-side-2 text-white"}`} title="Customers who owe you">{dueCount}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      {LOGIN_REQUIRED && <div className="mt-auto flex items-center justify-between gap-2 pl-3 pt-2 text-[15px] text-side-text">
        <span className="truncate">{userName}</span>
        <form action="/logout" method="post">
          <button className="h-11 whitespace-nowrap px-3 font-semibold text-white hover:underline">Log out</button>
        </form>
      </div>}
    </>
  );

  const bottom = owner
    ? [
        { label: "Home", href: "/", icon: "home" },
        { label: "Orders", href: "/orders", icon: "orders" },
        { label: "New order", href: "/orders/new", icon: "plus" },
        { label: "Stock", href: "/stock", icon: "stock" },
        { label: "Cash", href: "/cash", icon: "dues" },
      ]
    : [
        { label: "Orders", href: "/orders", icon: "orders" },
        { label: "Deliveries", href: "/deliveries", icon: "deliveries" },
        { label: "New order", href: "/orders/new", icon: "plus" },
        { label: "Stock", href: "/stock", icon: "stock" },
        { label: "Labour", href: "/labour", icon: "labour" },
      ];

  return (
    <div className="flex min-h-dvh">
      {/* Laptop */}
      <aside className="no-print on-dark sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col overflow-y-auto bg-side px-3.5 pb-2 pt-4 text-white lg:flex">{menu}</aside>

      {/* Phone: menu drawer */}
      {open && (
        <div className="no-print on-dark fixed inset-0 z-40 lg:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/55" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[292px] flex-col overflow-y-auto bg-side px-3.5 py-5 text-white">
            {menu}
            <button aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-2 top-4 flex h-11 w-11 items-center justify-center">
              <Icon name="close" />
            </button>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print on-dark sticky top-0 z-30 flex items-center gap-1 bg-side px-1.5 text-white lg:hidden">
          <button aria-label="Open menu" onClick={() => setOpen(true)} className="flex h-14 w-12 items-center justify-center">
            <Icon name="menu" />
          </button>
          <div className="truncate text-[18px] font-bold">{businessName}</div>
        </header>

        <main className="w-full flex-1 px-4 pb-32 pt-5 sm:px-6 lg:px-9 lg:pb-14 lg:pt-8">
          <div className="mx-auto w-full max-w-[1180px]">{children}</div>
        </main>

        {/* The order page shows its own Save bar here */}
        {!ordering && (
          <nav aria-label="Quick menu" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white pb-[max(4px,env(safe-area-inset-bottom))] lg:hidden">
            {bottom.map((i) => {
              const add = i.icon === "plus";
              const on = !add && isActive(path, i.href);
              return (
                <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={`press flex h-[62px] flex-col items-center justify-center gap-0.5 text-[13px] ${on ? "font-bold text-brand" : "font-medium text-ink-2"}`}>
                  <span className={`flex h-8 items-center justify-center rounded-md ${add ? "w-12 bg-accent text-side" : on ? "w-12 bg-brand-soft" : "w-12"}`}><Icon name={i.icon} size={22} /></span>
                  {i.label}
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
