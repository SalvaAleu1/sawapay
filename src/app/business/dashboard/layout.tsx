import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCurrentUserOrRedirect, logoutAction } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import Brand from "@/components/Brand";

const navItems = [
  ["/business/dashboard", "Overview"],
  ["/business/dashboard/transactions", "Transactions"],
  ["/business/dashboard/payment-links", "Payment links"],
  ["/business/dashboard/checkout", "Checkout"],
  ["/business/dashboard/qr", "QR payments"],
  ["/business/dashboard/kyb", "Verification"],
  ["/business/dashboard/settings", "Account & security"],
  ["/developers/dashboard", "Developer platform"]
] as const;

export default async function BusinessDashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  if (!business) redirect("/dashboard");

  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white/90 backdrop-blur-xl">
        <div className="container-page flex h-[68px] items-center justify-between">
          <Brand label="SawaPay Business" />
          <div className="flex items-center gap-2 sm:gap-4">
            <span className="hidden text-sm font-semibold text-ink-800/60 md:inline">{business.legalBusinessName}</span>
            {business.accessMode === "LINKED_TO_PERSONAL" && <Link href="/dashboard" className="rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50">Personal</Link>}
            <Link href="/dashboard/support" className="rounded-xl px-3 py-2 text-sm font-semibold text-ink-800/60 hover:bg-sand-50">Help</Link>
            <form action={logoutAction}><button className="rounded-xl px-3 py-2 text-sm font-semibold text-ink-800/60 hover:bg-sand-50">Sign out</button></form>
          </div>
        </div>
      </header>
      <div className="container-page grid gap-6 py-6 lg:grid-cols-[230px_1fr] lg:py-8">
        <aside>
          <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-black/5 bg-white p-2 shadow-sm lg:sticky lg:top-24 lg:flex-col lg:overflow-visible">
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
