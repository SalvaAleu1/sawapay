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
          <p className="mt-2 text-sm text-ink-800/60">Your permanent SPM merchant code and QR payload are created only after KYB approval.</p>
          <Link href="/business/dashboard/kyb" className="mt-4 inline-block text-sm font-semibold text-brand-700">Complete business verification →</Link>
        </section>
      </div>
    );
  }

  const payload = `sawapay://pay?merchant=${encodeURIComponent(business.merchantCode)}`;
  return (
    <div className="space-y-6">
      <div>
        <Link href="/business/dashboard" className="text-sm font-semibold text-brand-700">← Business dashboard</Link>
        <h1 className="mt-3 text-2xl font-bold text-ink-900">QR payments</h1>
        <p className="mt-1 text-sm text-ink-800/60">Your merchant payment payload for a SawaPay-compatible QR encoder.</p>
      </div>
      <section className="card p-7">
        <div className="rounded-2xl border border-dashed border-sand-200 bg-sand-50 p-8 text-center">
          <p className="text-xs uppercase tracking-wide text-ink-800/45">Merchant identifier</p>
          <p className="mt-2 font-mono text-2xl font-bold text-ink-900">{business.merchantCode}</p>
          <p className="mt-5 text-xs text-ink-800/45">QR payload</p>
          <p className="mt-2 break-all rounded-xl bg-white p-4 font-mono text-xs text-ink-800/70">{payload}</p>
        </div>
        <div className="mt-5 rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
          <strong>Important:</strong> this is the canonical merchant payload, not a fabricated QR image. A standards-compliant QR encoder should turn this payload into the printable/scannable asset used by customers.
        </div>
      </section>
    </div>
  );
}
