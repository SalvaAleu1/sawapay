import Link from "next/link";
import { getCurrentAdmin } from "@/lib/session";
import { adminLogoutAction } from "@/app/actions/admin";

const navItems = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/kyc", label: "KYC Review" },
  { href: "/admin/kyb", label: "KYB Review" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/exchange-rates", label: "Exchange Rates" },
  { href: "/admin/pricing", label: "Pricing" },
  { href: "/admin/risk", label: "Risk & Fraud" },
  { href: "/admin/routes", label: "Payment Routes" },
  { href: "/admin/settlements", label: "Bank Settlement" },
  { href: "/admin/audit-log", label: "Audit Log" }
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await getCurrentAdmin();

  if (!admin) {
    // Unauthenticated — render the login page (or any public admin
    // route) with no dashboard chrome around it.
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-ink-950 text-white">
      <header className="border-b border-white/10">
        <div className="container-page h-16 flex items-center justify-between">
          <span className="font-bold">SawaPay Admin</span>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-white/60">{admin.fullName} · {admin.role.replace("_", " ")}</span>
            <form action={adminLogoutAction}>
              <button className="text-white/70 hover:text-white font-medium">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <div className="container-page py-8 grid md:grid-cols-[200px_1fr] gap-8">
        <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href} className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-white/70 hover:bg-white/5 hover:text-white">
              {item.label}
            </Link>
          ))}
        </nav>
        <main>{children}</main>
      </div>
    </div>
  );
}
