import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";

export default async function CheckoutPage() {
  await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: (await requireCurrentUserOrRedirect()).id } });
  return <div className="space-y-6"><div><Link href="/business/dashboard" className="text-sm font-semibold text-brand-700">← Business dashboard</Link><h1 className="mt-3 text-2xl font-bold text-ink-900">Hosted checkout</h1><p className="mt-1 text-sm text-ink-800/60">Create payment experiences for your website or application.</p></div><section className="card p-6"><h2 className="font-semibold text-ink-900">Checkout infrastructure</h2><p className="mt-2 text-sm leading-6 text-ink-800/60">Your merchant identity is <span className="font-mono">{business.merchantCode}</span>. The database already supports checkout sessions; production checkout activation should be connected to your approved payment configuration and webhook flow rather than pretending an external payment succeeded.</p><div className="mt-5 rounded-xl bg-brand-50 p-4 text-sm text-brand-900">Use Payment Links today for a live SawaPay-account payment flow. API checkout can be enabled from the developer workspace as provider credentials and webhook endpoints are configured.</div><Link href="/business/dashboard/payment-links" className="btn-primary mt-5 inline-flex">Manage payment links</Link></section></div>;
}
