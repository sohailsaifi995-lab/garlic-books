"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icons";

type Item = { label: string; href: string; icon: string; ownerOnly?: boolean };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Daily work",
    items: [
      { label: "Home", href: "/", icon: "home", ownerOnly: true },
      { label: "Orders", href: "/orders", icon: "orders" },
      { label: "Deliveries", href: "/deliveries", icon: "deliveries" },
      { label: "Customers", href: "/customers", icon: "customers" },
    ],
  },
  {
    title: "Money",
    items: [
      { label: "Money to collect", href: "/dues", icon: "dues", ownerOnly: true },
      { label: "Profit", href: "/profit", icon: "profit", ownerOnly: true },
      { label: "Expenses", href: "/expenses", icon: "expenses", ownerOnly: true },
    ],
  },
  {
    title: "Garlic",
    items: [
      { label: "Stock", href: "/stock", icon: "stock" },
      { label: "Mandi rates", href: "/mandi", icon: "mandi", ownerOnly: true },
      { label: "Labour", href: "/labour", icon: "labour" },
    ],
  },
  {
    title: "Tools",
    items: [
      { label: "Calculator", href: "/calculator", icon: "calculator", ownerOnly: true },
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
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => owner || !i.ownerOnly) })).filter(
    (g) => g.items.length,
  );

  const nav = (
    <nav className="flex flex-col gap-0.5" aria-label="Main menu">
      {groups.map((g) => (
        <div key={g.title} className="flex flex-col gap-0.5">
          <div className="px-3 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-brand-light">{g.title}</div>
          {g.items.map((i) => {
            const on = isActive(path, i.href);
            return (
              <Link
                key={i.href}
                href={i.href}
                onClick={() => setOpen(false)}
                aria-current={on ? "page" : undefined}
                className={`flex h-10 items-center gap-3 rounded-lg px-3 text-[15px] ${
                  on ? "bg-white font-bold text-brand" : "text-[#dcebe2] hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon name={i.icon} size={20} />
                {i.label}
                {i.href === "/dues" && dueCount > 0 && (
                  <span className="ml-auto rounded-full bg-gold px-2 text-xs font-bold text-ink">{dueCount}</span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const brandBlock = (
    <>
      <div className="px-3 pb-4 text-[21px] font-extrabold leading-tight">{businessName}</div>
      <Link
        href="/orders/new"
        onClick={() => setOpen(false)}
        className="mb-1 flex h-11 items-center justify-center rounded-xl bg-gold font-bold text-ink hover:brightness-95"
      >
        + New order
      </Link>
    </>
  );

  const footer = (
    <div className="mt-auto border-t border-white/15 px-3 pt-3 text-sm text-[#dcebe2]">
      <div className="truncate">{userName}</div>
      <form action="/logout" method="post">
        <button className="mt-1 flex items-center gap-2 py-1 text-white/80 hover:text-white">
          <Icon name="logout" size={18} /> Log out
        </button>
      </form>
    </div>
  );

  const bottom: Item[] = owner
    ? [
        { label: "Home", href: "/", icon: "home" },
        { label: "Customers", href: "/customers", icon: "customers" },
        { label: "Order", href: "/orders/new", icon: "plus" },
        { label: "Stock", href: "/stock", icon: "stock" },
        { label: "Profit", href: "/profit", icon: "profit" },
      ]
    : [
        { label: "Orders", href: "/orders", icon: "orders" },
        { label: "Deliveries", href: "/deliveries", icon: "deliveries" },
        { label: "Order", href: "/orders/new", icon: "plus" },
        { label: "Stock", href: "/stock", icon: "stock" },
        { label: "Labour", href: "/labour", icon: "labour" },
      ];

  return (
    <div className="flex min-h-dvh">
      {/* Laptop: side menu */}
      <aside className="no-print sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col overflow-y-auto bg-brand px-3.5 py-5 text-white lg:flex">
        {brandBlock}
        {nav}
        {footer}
      </aside>

      {/* Phone: menu drawer */}
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[280px] flex-col overflow-y-auto bg-brand px-3.5 py-5 text-white">
            <button
              aria-label="Close menu"
              onClick={() => setOpen(false)}
              className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-white"
            >
              <Icon name="close" />
            </button>
            {brandBlock}
            {nav}
            {footer}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Phone: top bar */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-line bg-ground/95 px-4 py-2 backdrop-blur lg:hidden">
          <button
            aria-label="Open menu"
            onClick={() => setOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white"
          >
            <Icon name="menu" />
          </button>
          <div className="text-lg font-extrabold">{businessName}</div>
          {owner ? (
            <Link
              href="/settings"
              aria-label="Settings"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white"
            >
              <Icon name="settings" />
            </Link>
          ) : (
            <span className="w-11" />
          )}
        </header>

        <main className="w-full flex-1 px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-7">
          <div className="mx-auto w-full max-w-[1180px]">{children}</div>
        </main>

        {/* Phone: bottom bar */}
        <nav
          aria-label="Quick menu"
          className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line bg-white px-1 pb-[max(12px,env(safe-area-inset-bottom))] pt-2 lg:hidden"
        >
          {bottom.map((i) => {
            const on = isActive(path, i.href);
            if (i.icon === "plus")
              return (
                <Link key={i.href} href={i.href} className="flex min-w-[60px] flex-col items-center gap-0.5 text-[11px] font-bold text-brand">
                  <span className="-mt-6 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-brand text-white shadow">
                    <Icon name="plus" />
                  </span>
                  {i.label}
                </Link>
              );
            return (
              <Link
                key={i.href}
                href={i.href}
                aria-current={on ? "page" : undefined}
                className={`flex min-w-[60px] flex-col items-center gap-0.5 py-1 text-[11px] ${
                  on ? "font-bold text-brand" : "font-medium text-muted"
                }`}
              >
                <Icon name={i.icon} />
                {i.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
