import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { formatAmount } from "@/lib/currency";
import PaymentLinkForm from "./PaymentLinkForm";

export default async function PaymentLinksPage() {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: user.id } });
  const links = await prisma.paymentLink.findMany({
    where: { businessAccountId: business.id },
    orderBy: { createdAt: "desc" }
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-bold text-ink-900 mb-1">Payment Links</h1>
        <p className="text-sm text-ink-800/60">Create a shareable link customers can pay directly.</p>
      </div>

      <PaymentLinkForm />

      <div className="grid sm:grid-cols-2 gap-4">
        {links.map((link) => (
          <div key={link.id} className="card p-5">
            <div className="font-semibold text-ink-900">{link.title}</div>
            <div className="mt-1 text-lg font-bold text-brand-700">{formatAmount(link.amount.toString(), link.currencyCode)}</div>
            <div className="mt-2 text-xs font-mono text-ink-800/50 break-all">/pay/{link.slug}</div>
          </div>
        ))}
        {links.length === 0 && <div className="text-sm text-ink-800/50">No payment links yet.</div>}
      </div>
    </div>
  );
}
