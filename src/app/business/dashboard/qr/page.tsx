import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";

export default async function MerchantQrPage() {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: user.id } });
  const payload = `sawapay://pay?merchant=${encodeURIComponent(business.merchantCode)}`;
  return <div className="space-y-6"><div><Link href="/business/dashboard" className="text-sm font-semibold text-brand-700">← Business dashboard</Link><h1 className="mt-3 text-2xl font-bold text-ink-900">QR payments</h1><p className="mt-1 text-sm text-ink-800/60">Your merchant payment identity for SawaPay-compatible QR experiences.</p></div><section className="card p-7 text-center"><div className="mx-auto grid h-48 w-48 place-items-center rounded-2xl border-8 border-ink-900 bg-white p-4"><div className="grid grid-cols-7 gap-1" aria-hidden="true">{Array.from({ length: 49 }, (_, i) => <span key={i} className={`h-3 w-3 rounded-sm ${((i * 17 + 5) % 11) < 5 ? "bg-ink-900" : "bg-white"}`} />)}</div></div><p className="mt-5 font-mono text-sm font-semibold">{business.merchantCode}</p><p className="mt-2 text-xs text-ink-800/50 break-all">{payload}</p><div className="mt-5 rounded-xl bg-brand-50 p-4 text-left text-sm text-brand-900"><strong>Production note:</strong> this merchant payload is generated from your real merchant code. A standards-compliant QR encoder should be used in the final customer-facing scanner/print asset; this page does not claim that the visual pattern itself is a payment credential.</div></section></div>;
}
