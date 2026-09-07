import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import CheckoutWalletForm from "./CheckoutWalletForm";

export default async function HostedCheckoutPage({ params, searchParams }: { params: { id: string }; searchParams: { paid?: string } }) {
  const session = await prisma.checkoutSession.findUnique({
    where: { id: params.id },
    include: { businessAccount: true }
  });
  if (!session) notFound();

  const merchantName = session.businessAccount.tradingName || session.businessAccount.legalBusinessName;
  const expired = session.expiresAt <= new Date();
  const paid = session.status === "COMPLETED" || searchParams.paid === "1";

  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center px-5 py-12">
      <section className="card w-full p-7">
        <div className="text-sm font-semibold text-brand-700">SawaPay Secure Checkout</div>
        <h1 className="mt-3 text-2xl font-bold text-ink-900">Pay {merchantName}</h1>
        <div className="mt-6 rounded-xl bg-slate-50 p-5">
          <div className="text-sm text-ink-800/60">Amount due</div>
          <div className="mt-1 text-3xl font-bold text-ink-900">{session.currencyCode} {session.amount.toFixed(2)}</div>
        </div>
        {paid ? (
          <div className="mt-6 rounded-xl bg-green-50 p-4 text-sm text-green-800">Payment completed successfully.</div>
        ) : expired || session.status !== "CREATED" ? (
          <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">This checkout session is expired or unavailable.</div>
        ) : (
          <>
            <p className="mt-5 text-sm leading-6 text-ink-800/60">Sign in to your SawaPay account and authorize with your 4-digit transaction PIN. SawaPay never asks merchants to collect your PIN.</p>
            <CheckoutWalletForm sessionId={session.id} />
          </>
        )}
        {session.cancelUrl && !paid ? <a href={session.cancelUrl} className="mt-4 block text-center text-sm font-semibold text-ink-800/60">Cancel and return</a> : null}
        <Link href="/security" className="mt-6 block text-center text-xs text-ink-800/50">How SawaPay protects payments</Link>
      </section>
    </main>
  );
}
