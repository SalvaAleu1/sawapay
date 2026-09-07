import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { formatAmount } from "@/lib/currency";
import PaymentLinkCheckout from "./PaymentLinkCheckout";

export default async function PaymentLinkPage({ params }: { params: { slug: string } }) {
  const link = await prisma.paymentLink.findUnique({
    where: { slug: params.slug },
    include: { businessAccount: true }
  });
  const unavailable =
    !link ||
    !link.isActive ||
    Boolean(link.expiresAt && link.expiresAt <= new Date()) ||
    link.businessAccount.kybStatus !== "APPROVED" ||
    !link.businessAccount.merchantCode;
  if (unavailable || !link) {
    return (
      <main className="container-page py-20">
        <div className="card p-8 text-center">
          <h1 className="text-2xl font-bold">Payment link unavailable</h1>
          <p className="mt-2 text-sm text-ink-800/60">This payment request is inactive, expired, or unavailable.</p>
        </div>
      </main>
    );
  }
  const user = await getCurrentUser();
  const merchantName = link.businessAccount.tradingName || link.businessAccount.legalBusinessName;
  return (
    <main className="min-h-screen bg-sand-50 py-12">
      <div className="mx-auto max-w-lg px-5">
        <div className="mb-6 text-center font-bold text-ink-900">SawaPay</div>
        <section className="card p-7">
          <p className="text-xs uppercase tracking-wide text-ink-800/50">Secure payment request</p>
          <h1 className="mt-2 text-2xl font-bold text-ink-900">{link.title}</h1>
          <p className="mt-2 text-sm leading-6 text-ink-800/60">{link.description || "Payment to " + merchantName}</p>
          <div className="my-7 rounded-2xl bg-brand-50 p-6 text-center">
            <p className="text-sm text-brand-900/60">Amount</p>
            <p className="mt-1 text-4xl font-bold text-brand-900">{formatAmount(link.amount.toString(), link.currencyCode)}</p>
          </div>
          {user ? (
            <PaymentLinkCheckout slug={link.slug} attemptId={crypto.randomUUID()} />
          ) : (
            <div className="rounded-xl border border-sand-200 p-4 text-sm">
              <p className="font-medium text-ink-900">Sign in to pay securely</p>
              <p className="mt-1 text-ink-800/60">SawaPay requires an authenticated account and transaction PIN.</p>
              <a className="btn-primary mt-4 inline-flex" href={"/login?next=" + encodeURIComponent("/pay/" + link.slug)}>Sign in to pay</a>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
