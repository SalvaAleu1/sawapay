import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import KybReviewRow from "./KybReviewRow";

export default async function AdminKybPage() {
  await requireAdmin(["SUPER_ADMIN", "COMPLIANCE_ADMIN"]);
  const submissions = await prisma.kybSubmission.findMany({
    where: { status: { in: ["PENDING", "UNDER_REVIEW"] } },
    include: { businessAccount: { include: { user: true } } },
    orderBy: { submittedAt: "asc" },
    take: 50
  });

  return (
    <div>
      <h1 className="text-xl font-bold mb-1">KYB Review</h1>
      <p className="text-sm text-white/50 mb-6">{submissions.length} business submission(s) awaiting decision.</p>
      <div className="space-y-4">
        {submissions.map((s) => (
          <KybReviewRow
            key={s.id}
            submission={{
              id: s.id,
              legalBusinessName: s.legalBusinessName,
              registrationNumber: s.registrationNumber,
              registrationCountry: s.registrationCountry,
              businessAddress: s.businessAddress,
              ownerEmail: s.businessAccount.user.email,
              submittedAt: s.submittedAt.toLocaleString()
            }}
          />
        ))}
        {submissions.length === 0 && <p className="text-white/40 text-sm">Nothing to review.</p>}
      </div>
    </div>
  );
}
