import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";

export default async function NotificationsPage() {
  const user = await requireCurrentUserOrRedirect();
  const notifications = await prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50 });
  return <div className="space-y-5"><div><Link href="/dashboard" className="text-sm font-semibold text-brand-700">← Dashboard</Link><h1 className="mt-3 text-2xl font-bold text-ink-900">Notifications</h1><p className="mt-1 text-sm text-ink-800/60">Security, account and transaction updates.</p></div><div className="card overflow-hidden">{notifications.map((n) => <article key={n.id} className={`border-b border-sand-100 p-5 last:border-0 ${!n.readAt ? "bg-brand-50/40" : ""}`}><div className="flex justify-between gap-4"><div><p className="font-semibold text-ink-900">{n.title}</p><p className="mt-1 text-sm leading-6 text-ink-800/65">{n.body}</p></div>{!n.readAt && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-label="Unread" />}</div><p className="mt-3 text-xs text-ink-800/45">{n.category} · {n.createdAt.toLocaleString()}</p></article>)}{notifications.length === 0 && <p className="p-10 text-center text-sm text-ink-800/50">You have no notifications.</p>}</div></div>;
}
