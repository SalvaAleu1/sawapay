import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCurrentUserOrRedirect, logoutAction } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import Brand from "@/components/Brand";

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

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  if (business) redirect("/business/dashboard");

  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white/90 backdrop-blur-xl">
        <div className="container-page flex h-[68px] items-center justify-between">
          <Brand />
          <div className="flex items-center gap-2 sm:gap-4">
            <span className="hidden text-sm font-semibold text-ink-800/60 md:inline">{user.fullName}</span>
            <Link href="/dashboard/notifications" className="rounded-xl px-3 py-2 text-sm font-semibold text-ink-800/60 hover:bg-sand-50">Alerts</Link>
            <form action={logoutAction}><button className="rounded-xl px-3 py-2 text-sm font-semibold text-ink-800/60 hover:bg-sand-50">Sign out</button></form>
          </div>
        </div>
      </header>
      <div className="container-page grid gap-6 py-6 md:grid-cols-[220px_1fr] md:py-8">
        <aside>
          <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-black/5 bg-white p-2 shadow-sm md:sticky md:top-24 md:flex-col md:overflow-visible">
            {navItems.map(([href,label]) => (
              <Link key={href} href={href} className="whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-800/65 transition hover:bg-brand-50 hover:text-brand-800">
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
