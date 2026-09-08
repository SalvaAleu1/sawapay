import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";

export default async function CheckoutPage() {
  await requireCurrentUserOrRedirect();
  return <div className="space-y-6"><div><Link href="/business/dashboard" className="text-sm font-semibold text-brand-700">← Business dashboard</Link><h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-950">Hosted checkout</h1><p className="mt-2 text-sm text-ink-800/55">Create a SawaPay checkout experience for your website or application.</p></div><section className="card p-6"><h2 className="font-bold text-ink-950">Accept online payments</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-ink-800/55">Use the Developer Platform to create checkout sessions, manage application access and receive payment updates.</p><div className="mt-5 flex flex-wrap gap-3"><Link href="/developers/dashboard" className="btn-primary">Open Developer Platform</Link><Link href="/business/dashboard/payment-links" className="btn-secondary">Payment links</Link></div></section></div>;
}
