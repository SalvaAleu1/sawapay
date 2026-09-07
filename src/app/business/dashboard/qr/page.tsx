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
          <p className="font-semibold text-ink-900">Merchant QR is not available yet.</p>
          <p className="mt-2 text-sm text-ink-800/60">Your permanent SPM merchant code and scannable QR are enabled after KYB approval.</p>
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
          <a href={scanPath} target="_blank" rel="noreferrer" className="rounded-xl border border-sand-200 px-4 py-2 text-sm font-semibold text-ink-800">Test payment page</a>
        </div>
        <div className="mt-5 rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
          <strong>No third-party QR service:</strong> SawaPay generates the QR internally. The QR contains only the merchant payment URL; no PIN, balance, customer information, or secret is encoded.
        </div>
      </section>
    </div>
  );
}
