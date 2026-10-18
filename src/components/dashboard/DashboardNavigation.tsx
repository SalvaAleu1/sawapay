"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const navItems = [
  ["/dashboard", "Overview"],
  ["/dashboard/send", "Send"],
  ["/dashboard/receive", "Receive"],
  ["/dashboard/pay", "Pay"],
  ["/dashboard/deposit", "Add money"],
  ["/dashboard/withdraw", "Withdraw"],
  ["/dashboard/exchange", "Exchange"],
  ["/dashboard/transactions", "Transactions"],
  ["/dashboard/notifications", "Notifications"],
  ["/dashboard/kyc", "Verification"],
  ["/dashboard/support", "Support"],
  ["/dashboard/settings", "Settings"]
] as const;

export default function DashboardNavigation() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <nav aria-label="Dashboard navigation" className="min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="dashboard-navigation-links"
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold text-ink-800 shadow-sm lg:hidden"
      >
        <span>{navItems.find(([href]) => href === pathname)?.[1] ?? "Dashboard menu"}</span>
        <span aria-hidden="true" className="text-lg leading-none">{open ? "×" : "☰"}</span>
      </button>

      <div
        id="dashboard-navigation-links"
        className={[
          "mt-2 gap-1 rounded-2xl border border-black/5 bg-white p-2 shadow-sm",
          open ? "grid grid-cols-2 sm:grid-cols-3" : "hidden",
          "lg:mt-0 lg:flex lg:flex-wrap lg:overflow-x-auto"
        ].join(" ")}
      >
        {navItems.map(([href, label]) => {
          const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/"));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              onClick={() => setOpen(false)}
              className={[
                "flex min-h-10 min-w-0 items-center rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
                active ? "bg-brand-50 text-brand-800" : "text-ink-800/65 hover:bg-brand-50 hover:text-brand-800",
                "lg:whitespace-nowrap"
              ].join(" ")}
            >
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
