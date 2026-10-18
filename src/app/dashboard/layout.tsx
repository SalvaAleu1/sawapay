import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCurrentUserOrRedirect, logoutAction } from "@/app/actions/auth";
import Brand from "@/components/Brand";
import DashboardNavigation from "@/components/dashboard/DashboardNavigation";



export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCurrentUserOrRedirect();
  if (user.accountType === "BUSINESS") redirect("/business/dashboard");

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
      <div className="container-page min-w-0 py-3 sm:py-5 lg:py-8">
        <div className="mb-4 min-w-0 lg:mb-6">
          <DashboardNavigation />
        </div>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
