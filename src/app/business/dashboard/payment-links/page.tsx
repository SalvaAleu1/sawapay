import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { deactivatePaymentLinkAction } from "@/app/actions/business";
import { prisma } from "@/lib/db";
import { formatAmount } from "@/lib/currency";
import PaymentLinkForm from "./PaymentLinkForm";

export default async function PaymentLinksPage() {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: user.id } });
  const links = await prisma.paymentLink.findMany({
    where: { businessAccountId: business.id },
    include: { _count: { select: { payments: true } } },
    orderBy: { createdAt: "desc" }
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-bold text-ink-900 mb-1">Payment Links</h1>
        <p className="text-sm text-ink-800/60">Create retry-safe shareable payment requests for customers.</p>
      </div>
      <PaymentLinkForm />
      <div className="grid sm:grid-cols-2 gap-4">
        {links.map((link) => {
          const expired = Boolean(link.expiresAt && link.expiresAt <= new Date());
          const available = link.isActive && !expired;
          const href = "/pay/" + link.slug;
          return (
            <div key={link.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-ink-900">{link.title}</div>
                  <div className="mt-1 text-lg font-bold text-brand-700">
                    {formatAmount(link.amount.toString(), link.currencyCode)}
                  </div>
                </div>
                <span className={available
                  ? "rounded-full bg-green-50 px-2 py-1 text-xs font-semibold text-green-700"
                  : "rounded-full bg-sand-100 px-2 py-1 text-xs font-semibold text-ink-800/50"}>
                  {available ? "ACTIVE" : expired ? "EXPIRED" : "INACTIVE"}
                </span>
              </div>
              <a href={href} target="_blank" rel="noreferrer" className="mt-3 block break-all font-mono text-xs text-brand-700 hover:underline">
                {href}
              </a>
              <div className="mt-3 text-xs text-ink-800/50">
                {link._count.payments} successful payment(s)
                {link.expiresAt ? " · Expires " + link.expiresAt.toLocaleString() : " · No expiry"}
              </div>
              {link.isActive && !expired ? (
                <form action={deactivatePaymentLinkAction} className="mt-4">
                  <input type="hidden" name="paymentLinkId" value={link.id} />
                  <button className="text-xs font-semibold text-red-600">Deactivate link</button>
                </form>
              ) : null}
            </div>
          );
        })}
        {links.length === 0 && <div className="text-sm text-ink-800/50">No payment links yet.</div>}
      </div>
    </div>
  );
}
