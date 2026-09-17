import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { formatAmount } from "@/lib/currency";
import { getCheckoutMethodAvailability } from "@/lib/gateway/checkoutMethods";
import PaymentLinkCheckout from "./PaymentLinkCheckout";
import CardPaymentLinkButton from "./CardPaymentLinkButton";
import Brand from "@/components/Brand";

export default async function PaymentLinkPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const link = await prisma.paymentLink.findUnique({ where: { slug }, include: { businessAccount: true } });
  const unavailable = !link || !link.isActive || Boolean(link.expiresAt && link.expiresAt <= new Date()) || link.businessAccount.kybStatus !== "APPROVED" || !link.businessAccount.merchantCode;
  if (unavailable || !link) {
    return (
      <main className="min-h-screen bg-[#f6f8f7] px-5 py-16">
        <div className="mx-auto max-w-lg card p-8 text-center">
          <div className="flex justify-center"><Brand /></div>
          <h1 className="mt-8 text-2xl font-extrabold">Payment unavailable</h1>
          <p className="mt-2 text-sm text-ink-800/55">This payment request is no longer available.</p>
        </div>
      </main>
    );
  }

  const [user, methods] = await Promise.all([
    getCurrentUser(),
    getCheckoutMethodAvailability({
      amount: link.amount.toString(),
      currencyCode: link.currencyCode,
      merchantCountryCode: link.businessAccount.registrationCountry
    })
  ]);
  const merchantName = link.businessAccount.tradingName || link.businessAccount.legalBusinessName;

  return (
    <main className="min-h-screen bg-[#f6f8f7] px-5 py-10">
      <div className="mx-auto max-w-lg">
        <div className="mb-8 flex justify-center"><Brand /></div>
        <section className="card p-6 sm:p-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-700">Payment request</p>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-950">{link.title}</h1>
          <p className="mt-2 text-sm leading-6 text-ink-800/55">{link.description || "Payment to " + merchantName}</p>
          <div className="my-7 rounded-2xl bg-ink-950 p-6 text-white">
            <p className="text-xs text-white/45">Amount</p>
            <p className="mt-2 text-3xl font-extrabold">{formatAmount(link.amount.toString(), link.currencyCode)}</p>
          </div>

          <div className="rounded-2xl border border-black/5 p-4">
            <h2 className="text-sm font-extrabold text-ink-950">Pay with SawaPay</h2>
            <p className="mt-1 text-xs leading-5 text-ink-800/50">Use your SawaPay balance and authorize the payment with your transaction PIN.</p>
            <div className="mt-4">
              {user ? (
                <PaymentLinkCheckout slug={link.slug} attemptId={crypto.randomUUID()} />
              ) : (
                <div className="rounded-xl bg-sand-50 p-4 text-sm">
                  <p className="font-bold text-ink-950">Sign in to continue</p>
                  <p className="mt-1 leading-6 text-ink-800/55">Sign in to review and approve this payment from your SawaPay account.</p>
                  <a className="btn-primary mt-4" href={"/login?next=" + encodeURIComponent("/pay/" + link.slug)}>Sign in to pay</a>
                </div>
              )}
            </div>
          </div>

          {methods.card ? (
            <div className="mt-4 rounded-2xl border border-black/5 p-4">
              <h2 className="text-sm font-extrabold text-ink-950">Pay by debit or credit card</h2>
              <p className="mt-1 text-xs leading-5 text-ink-800/50">Continue to a secure hosted card checkout. A SawaPay account is not required for card payment.</p>
              <div className="mt-4"><CardPaymentLinkButton slug={link.slug} /></div>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
