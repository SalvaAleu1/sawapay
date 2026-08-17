import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { logoutAction } from "@/app/actions/auth";

const navItems = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/send", label: "Send" },
  { href: "/dashboard/receive", label: "Receive" },
  { href: "/dashboard/pay", label: "Pay Merchant" },
  { href: "/dashboard/deposit", label: "Add Money" },
  { href: "/dashboard/withdraw", label: "Withdraw" },
  { href: "/dashboard/transactions", label: "Transactions" },
  { href: "/dashboard/kyc", label: "KYC" },
  { href: "/dashboard/settings", label: "Settings" }
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCurrentUserOrRedirect();

  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  if (business) redirect("/business/dashboard");

  return (
    <div className="min-h-screen bg-sand-50">
      <header className="border-b border-sand-100 bg-white">
        <div className="container-page h-16 flex items-center justify-between">
          <Link href="/" className="font-bold text-ink-900">SawaPay</Link>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-ink-800/60 hidden sm:inline">{user.fullName}</span>
            <form action={logoutAction}>
              <button className="text-ink-800/70 hover:text-brand-700 font-medium">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <div className="container-page py-8 grid md:grid-cols-[200px_1fr] gap-8">
        <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-ink-800/75 hover:bg-white hover:text-brand-700"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <main>{children}</main>
      </div>
    </div>
  );
}
