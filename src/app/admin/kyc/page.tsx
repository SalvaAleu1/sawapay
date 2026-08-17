import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import KycReviewRow from "./KycReviewRow";

export default async function AdminKycPage() {
  await requireAdmin(["SUPER_ADMIN", "COMPLIANCE_ADMIN"]);

  const submissions = await prisma.kycSubmission.findMany({
    where: { status: { in: ["PENDING", "UNDER_REVIEW"] } },
    include: { user: true },
    orderBy: { submittedAt: "asc" },
    take: 50
  });

  return (
    <div>
      <h1 className="text-xl font-bold mb-1">KYC Review</h1>
      <p className="text-sm text-white/50 mb-6">{submissions.length} submission(s) awaiting decision.</p>

      <div className="space-y-4">
        {submissions.map((s) => (
          <KycReviewRow
            key={s.id}
            submission={{
              id: s.id,
              userFullName: s.user.fullName,
              userEmail: s.user.email,
              idType: s.idType,
              idNumber: s.idNumber,
              nationality: s.nationality,
              submittedAt: s.submittedAt.toLocaleString()
            }}
          />
        ))}
        {submissions.length === 0 && <p className="text-white/40 text-sm">Nothing to review.</p>}
      </div>
    </div>
  );
}
