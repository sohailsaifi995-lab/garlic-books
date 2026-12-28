"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icons";

type Item = { label: string; href: string; ownerOnly?: boolean };

// In the order the day goes: sell, handle garlic, look at money.
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Selling",
    items: [
      { label: "Home", href: "/", ownerOnly: true },
      { label: "Orders", href: "/orders" },
      { label: "Deliveries", href: "/deliveries" },
      { label: "Customers", href: "/customers" },
    ],
  },
  {
    title: "Garlic",
    items: [
      { label: "Stock and peeling", href: "/stock" },
      { label: "Weekly closing", href: "/closing", ownerOnly: true },
      { label: "Labour", href: "/labour" },
      { label: "Mandi rates", href: "/mandi", ownerOnly: true },
    ],
  },
  {
    title: "Money",
    items: [
      { label: "Cash flow", href: "/cash", ownerOnly: true },
      { label: "Money to collect", href: "/dues", ownerOnly: true },
      { label: "Expenses", href: "/expenses", ownerOnly: true },
      { label: "Profit", href: "/profit", ownerOnly: true },
      { label: "Business health", href: "/health", ownerOnly: true },
    ],
  },
  {
    title: "Other",
    items: [
      { label: "Price calculator", href: "/calculator", ownerOnly: true },
      { label: "Settings", href: "/settings", ownerOnly: true },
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

  const menu = (
    <>
      <div className="pb-4 text-[20px] font-bold leading-tight">{businessName}</div>
      <Link href="/orders/new" onClick={() => setOpen(false)} className="mb-3 flex h-11 shrink-0 items-center justify-center rounded-md bg-brand text-[16px] font-semibold text-white hover:bg-brand-dark">
        New order
      </Link>
      <nav aria-label="Main menu">
        {groups.map((g) => (
          <div key={g.title} className="border-t border-line py-2">
            <div className="py-1 text-[13px] text-muted">{g.title}</div>
            {g.items.map((i) => {
              const on = isActive(path, i.href);
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={() => setOpen(false)}
                  aria-current={on ? "page" : undefined}
                  className={`-ml-5 flex h-11 items-center justify-between border-l-4 pl-4 pr-1 text-[16px] lg:h-[34px] ${
                    on ? "border-ink font-bold text-ink" : "border-transparent text-ink-2 hover:text-brand"
                  }`}
                >
                  {i.label}
                  {i.href === "/dues" && dueCount > 0 && <span className="text-[14px] font-medium text-muted" title="Customers who owe you">{dueCount}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3 text-[14px] text-muted">
        <span className="truncate">{userName}</span>
        <form action="/logout" method="post">
          <button className="whitespace-nowrap py-2 text-brand hover:underline">Log out</button>
        </form>
      </div>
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
      {/* Laptop: contents page, bound with a cloth spine */}
      <aside className="no-print sticky top-0 hidden h-dvh w-[232px] shrink-0 border-r border-line lg:flex">
        <div className="spine w-[14px] shrink-0" aria-hidden="true" />
        <div className="flex flex-1 flex-col overflow-y-auto px-5 py-5">{menu}</div>
      </aside>

      {/* Phone: menu drawer */}
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/45" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[284px] bg-white">
            <div className="spine w-[14px] shrink-0" aria-hidden="true" />
            <div className="flex flex-1 flex-col overflow-y-auto px-5 py-5">{menu}</div>
            <button aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center">
              <Icon name="close" />
            </button>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center gap-1 bg-cover px-1.5 text-white lg:hidden">
          <button aria-label="Open menu" onClick={() => setOpen(true)} className="flex h-12 w-11 items-center justify-center">
            <Icon name="menu" />
          </button>
          <div className="truncate text-[17px] font-semibold">{businessName}</div>
        </header>

        <main className="w-full flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-12 lg:pb-16 lg:pt-9">
          <div className="mx-auto w-full max-w-[1160px]">{children}</div>
        </main>

        <nav
          aria-label="Quick menu"
          className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line-strong bg-white pb-[max(4px,env(safe-area-inset-bottom))] lg:hidden"
        >
          {bottom.map((i) => {
            const add = i.icon === "plus";
            const on = !add && isActive(path, i.href) && !path.startsWith("/orders/new");
            return (
              <Link
                key={i.href}
                href={i.href}
                aria-current={on ? "page" : undefined}
                className={`flex h-[56px] flex-col items-center justify-center gap-0.5 border-t-[3px] text-[13px] ${
                  add ? "border-brand bg-brand font-semibold text-white" : on ? "border-ink font-bold text-ink" : "border-transparent text-muted"
                }`}
              >
                <Icon name={i.icon} size={21} />
                {i.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
