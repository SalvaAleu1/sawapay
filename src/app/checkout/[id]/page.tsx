import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCheckoutMethodAvailability } from "@/lib/gateway/checkoutMethods";
import CheckoutWalletForm from "./CheckoutWalletForm";
import CardCheckoutButton from "./CardCheckoutButton";
import Brand from "@/components/Brand";

export default async function HostedCheckoutPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string; card?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const session = await prisma.checkoutSession.findUnique({
    where: { id },
    include: { businessAccount: true }
  });
  if (!session) notFound();

  const merchantName = session.businessAccount.tradingName || session.businessAccount.legalBusinessName;
  const expired = session.expiresAt <= new Date();
  const paid = session.status === "COMPLETED" || query.paid === "1";
  const processing = session.status === "PENDING" || session.status === "PROCESSING";
  const methods = !paid && !expired && session.status === "CREATED"
    ? await getCheckoutMethodAvailability({
        amount: session.amount.toString(),
        currencyCode: session.currencyCode,
        merchantCountryCode: session.businessAccount.registrationCountry
      })
    : null;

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
            <div className="mt-6 space-y-4">
              <div className="rounded-xl bg-brand-50 p-4 text-sm font-semibold text-brand-800">Payment completed.</div>
              {session.successUrl ? (
                <a href={session.successUrl} className="btn-primary block w-full text-center">Return to {merchantName}</a>
              ) : null}
            </div>
          ) : expired ? (
            <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">This checkout has expired.</div>
          ) : processing ? (
            <div className="mt-6 space-y-3">
              <div className="rounded-xl bg-blue-50 p-4 text-sm font-semibold text-blue-800">
                Your payment is being confirmed. This page will show completion after SawaPay receives the verified payment update.
              </div>
              {query.card === "cancel" ? (
                <p className="text-sm leading-6 text-ink-800/55">You returned from the card page before completion. If the provider confirms cancellation, this checkout becomes available to try again.</p>
              ) : null}
              <a href={`/checkout/${session.id}`} className="btn-secondary block w-full text-center">Refresh payment status</a>
            </div>
          ) : session.status !== "CREATED" ? (
            <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">This checkout is no longer available.</div>
          ) : (
            <>
              <div className="mt-6 rounded-2xl border border-black/5 p-4">
                <h2 className="text-sm font-extrabold text-ink-950">Pay with SawaPay</h2>
                <p className="mt-1 text-xs leading-5 text-ink-800/50">Sign in to SawaPay and approve the payment with your 4-digit transaction PIN.</p>
                <CheckoutWalletForm sessionId={session.id} />
              </div>
              {methods?.card ? (
                <div className="mt-4 rounded-2xl border border-black/5 p-4">
                  <h2 className="text-sm font-extrabold text-ink-950">Pay with debit or credit card</h2>
                  <p className="mt-1 text-xs leading-5 text-ink-800/50">Continue to the acquiring provider&apos;s secure hosted card page.</p>
                  <CardCheckoutButton
                    sessionId={session.id}
                    providerKey={methods.card.providerKey}
                    providerName={methods.card.providerName}
                  />
                </div>
              ) : null}
            </>
          )}

          {session.cancelUrl && !paid && !processing ? (
            <a href={session.cancelUrl} className="mt-5 block text-center text-sm font-bold text-ink-800/55">Cancel and return</a>
          ) : null}
          <Link href="/security" className="mt-6 block text-center text-xs font-semibold text-brand-700">Payment security</Link>
        </section>
      </div>
    </main>
  );
}
