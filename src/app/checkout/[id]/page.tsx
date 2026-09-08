import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import CheckoutWalletForm from "./CheckoutWalletForm";
import Brand from "@/components/Brand";

export default async function HostedCheckoutPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const session = await prisma.checkoutSession.findUnique({ where: { id }, include: { businessAccount: true } });
  if (!session) notFound();
  const merchantName = session.businessAccount.tradingName || session.businessAccount.legalBusinessName;
  const expired = session.expiresAt <= new Date();
  const paid = session.status === "COMPLETED" || query.paid === "1";
  return (
    <main className="min-h-screen bg-[#f6f8f7] px-5 py-10">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-8 flex justify-center"><Brand /></div>
        <section className="card p-6 sm:p-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-700">Secure checkout</p>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-950">Pay {merchantName}</h1>
          <div className="mt-6 rounded-2xl bg-ink-950 p-6 text-white">
            <p className="text-xs text-white/45">Amount due</p>
            <p className="mt-2 text-3xl font-extrabold">{session.currencyCode} {session.amount.toFixed(2)}</p>
          </div>
          {paid ? (
            <div className="mt-6 rounded-xl bg-brand-50 p-4 text-sm font-semibold text-brand-800">Payment completed.</div>
          ) : expired || session.status !== "CREATED" ? (
            <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">This checkout is no longer available.</div>
          ) : (
            <>
              <p className="mt-5 text-sm leading-6 text-ink-800/55">Sign in to SawaPay and approve the payment with your transaction PIN.</p>
              <CheckoutWalletForm sessionId={session.id} />
            </>
          )}
          {session.cancelUrl && !paid ? <a href={session.cancelUrl} className="mt-5 block text-center text-sm font-bold text-ink-800/55">Cancel and return</a> : null}
          <Link href="/security" className="mt-6 block text-center text-xs font-semibold text-brand-700">Payment security</Link>
        </section>
      </div>
    </main>
  );
}
