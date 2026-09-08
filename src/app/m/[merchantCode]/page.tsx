import crypto from "node:crypto";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import MerchantQrCheckout from "./MerchantQrCheckout";
import Brand from "@/components/Brand";

export default async function MerchantPaymentPage({ params }: { params: Promise<{ merchantCode: string }> }) {
  const { merchantCode } = await params;
  const merchant = await prisma.businessAccount.findUnique({ where: { merchantCode: merchantCode.toUpperCase() } });
  if (!merchant || merchant.kybStatus !== "APPROVED" || !merchant.merchantCode) notFound();
  const user = await getCurrentUser();
  const name = merchant.tradingName || merchant.legalBusinessName;
  return (
    <main className="min-h-screen bg-[#f6f8f7] px-5 py-10">
      <div className="mx-auto max-w-lg">
        <div className="mb-8 flex justify-center"><Brand /></div>
        <section className="card p-6 sm:p-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-700">Merchant payment</p>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-950">Pay {name}</h1>
          <p className="mt-2 text-sm leading-6 text-ink-800/55">Enter the payment amount, review the details and approve securely from your SawaPay account.</p>
          {user ? <MerchantQrCheckout merchantCode={merchant.merchantCode} attemptId={crypto.randomUUID()} /> : (
            <div className="mt-6 rounded-2xl border border-black/5 bg-sand-50 p-5 text-sm">
              <p className="font-bold text-ink-950">Sign in to continue</p>
              <p className="mt-1 leading-6 text-ink-800/55">Your payment details are entered after secure sign-in.</p>
              <a className="btn-primary mt-4" href={"/login?next=" + encodeURIComponent("/m/" + merchant.merchantCode)}>Sign in to pay</a>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
