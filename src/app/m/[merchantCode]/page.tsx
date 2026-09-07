import crypto from "node:crypto";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import MerchantQrCheckout from "./MerchantQrCheckout";

export default async function MerchantPaymentPage({ params }: { params: { merchantCode: string } }) {
  const merchant = await prisma.businessAccount.findUnique({
    where: { merchantCode: params.merchantCode.toUpperCase() }
  });
  if (!merchant || merchant.kybStatus !== "APPROVED" || !merchant.merchantCode) notFound();
  const user = await getCurrentUser();
  const name = merchant.tradingName || merchant.legalBusinessName;
  return (
    <main className="min-h-screen bg-sand-50 py-12">
      <div className="mx-auto max-w-lg px-5">
        <div className="mb-6 text-center font-bold text-ink-900">SawaPay</div>
        <section className="card p-7">
          <p className="text-xs uppercase tracking-wide text-ink-800/50">Merchant QR payment</p>
          <h1 className="mt-2 text-2xl font-bold text-ink-900">Pay {name}</h1>
          <p className="mt-2 font-mono text-xs text-ink-800/45">{merchant.merchantCode}</p>
          {user ? (
            <MerchantQrCheckout merchantCode={merchant.merchantCode} attemptId={crypto.randomUUID()} />
          ) : (
            <div className="mt-6 rounded-xl border border-sand-200 p-4 text-sm">
              <p className="font-medium text-ink-900">Sign in to continue</p>
              <p className="mt-1 text-ink-800/60">The QR identifies the merchant; your amount and transaction PIN are entered only after secure sign-in.</p>
              <a className="btn-primary mt-4 inline-flex" href={"/login?next=" + encodeURIComponent("/m/" + merchant.merchantCode)}>Sign in to pay</a>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
