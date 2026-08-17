import Link from "next/link";
import { requireCurrentUserOrRedirect, logoutAction } from "@/app/actions/auth";

export default async function DeveloperDashboardLayout({ children }: { children: React.ReactNode }) {
  await requireCurrentUserOrRedirect();

  return (
    <div className="min-h-screen bg-sand-50">
      <header className="border-b border-sand-100 bg-white">
        <div className="container-page h-16 flex items-center justify-between">
          <Link href="/" className="font-bold text-ink-900">SawaPay Developers</Link>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/docs" className="text-ink-800/70 hover:text-brand-700 font-medium">Docs</Link>
            <form action={logoutAction}>
              <button className="text-ink-800/70 hover:text-brand-700 font-medium">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <div className="container-page py-8">{children}</div>
    </div>
  );
}
