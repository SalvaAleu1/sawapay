import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";

export default async function MerchantQrPage() {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: user.id } });
  if (!business.merchantCode || business.kybStatus !== "APPROVED") {
    return (
      <div className="space-y-6">
        <div>
          <Link href="/business/dashboard" className="text-sm font-semibold text-brand-700">← Business dashboard</Link>
          <h1 className="mt-3 text-2xl font-bold text-ink-900">QR payments</h1>
        </div>
        <section className="card p-7">
          <p className="font-semibold text-ink-900">Complete business verification to use QR payments.</p>
          <p className="mt-2 text-sm text-ink-800/60">Your business QR becomes available after verification is approved.</p>
          <Link href="/business/dashboard/kyb" className="mt-4 inline-block text-sm font-semibold text-brand-700">Complete business verification →</Link>
        </section>
      </div>
    );
  }
  const endpoint = "/api/merchant-qr/" + business.merchantCode;
  const scanPath = "/m/" + business.merchantCode;
  return (
    <div className="space-y-6">
      <div>
        <Link href="/business/dashboard" className="text-sm font-semibold text-brand-700">← Business dashboard</Link>
        <h1 className="mt-3 text-2xl font-bold text-ink-900">QR payments</h1>
        <p className="mt-1 text-sm text-ink-800/60">Print or display this QR. Customers scan it, sign in, enter the amount, and authorize with their transaction PIN.</p>
      </div>
      <section className="card p-7">
        <div className="mx-auto max-w-sm rounded-2xl border border-sand-200 bg-white p-6 text-center">
          <img src={endpoint} width={320} height={320} alt={"SawaPay merchant QR for " + business.merchantCode} className="mx-auto w-full" />
          <p className="mt-4 font-mono text-lg font-bold text-ink-900">{business.merchantCode}</p>
          <p className="mt-2 break-all text-xs text-ink-800/45">{scanPath}</p>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <a href={endpoint + "?download=1"} className="btn-primary inline-flex">Download SVG</a>
          <a href={scanPath} target="_blank" rel="noreferrer" className="rounded-xl border border-sand-200 px-4 py-2 text-sm font-semibold text-ink-800">Open payment page</a>
        </div>
      </section>
    </div>
  );
}
