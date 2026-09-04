import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { logoutAction } from "@/app/actions/auth";

const navItems = [
  ["/dashboard", "Overview"], ["/dashboard/send", "Send"], ["/dashboard/receive", "Receive"], ["/dashboard/pay", "Pay"], ["/dashboard/deposit", "Add money"], ["/dashboard/withdraw", "Withdraw"], ["/dashboard/exchange", "Exchange"], ["/dashboard/transactions", "Transactions"], ["/dashboard/kyc", "Verification"], ["/dashboard/support", "Support"], ["/dashboard/settings", "Settings"]
] as const;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  if (business) redirect("/business/dashboard");
  return <div className="min-h-screen bg-sand-50"><header className="sticky top-0 z-20 border-b border-sand-100 bg-white/95 backdrop-blur"><div className="container-page h-16 flex items-center justify-between"><Link href="/" className="font-bold text-ink-900">SawaPay</Link><div className="flex items-center gap-4 text-sm"><span className="hidden sm:inline text-ink-800/60">{user.fullName}</span><Link href="/dashboard/support" className="text-ink-800/70 hover:text-brand-700">Help</Link><form action={logoutAction}><button className="font-medium text-ink-800/70 hover:text-brand-700">Sign out</button></form></div></div></header><div className="container-page py-6 md:py-8 grid md:grid-cols-[210px_1fr] gap-6"><nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible pb-1">{navItems.map(([href,label]) => <Link key={href} href={href} className="whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium text-ink-800/75 hover:bg-white hover:text-brand-700">{label}</Link>)}</nav><main className="min-w-0">{children}</main></div></div>;
}
