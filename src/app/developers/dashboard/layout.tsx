import Link from "next/link";
import { requireCurrentUserOrRedirect, logoutAction } from "@/app/actions/auth";
import Brand from "@/components/Brand";

export default async function DeveloperDashboardLayout({ children }: { children: React.ReactNode }) {
  await requireCurrentUserOrRedirect();
  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white/90 backdrop-blur-xl">
        <div className="container-page flex h-[68px] items-center justify-between">
          <Brand label="SawaPay Developers" />
          <div className="flex items-center gap-2">
            <Link href="/docs" className="rounded-xl px-3 py-2 text-sm font-semibold text-ink-800/60 hover:bg-sand-50">Docs</Link>
            <form action={logoutAction}><button className="rounded-xl px-3 py-2 text-sm font-semibold text-ink-800/60 hover:bg-sand-50">Sign out</button></form>
          </div>
        </div>
      </header>
      <div className="container-page py-7 md:py-9">{children}</div>
    </div>
  );
}
