import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";

type Tx = Prisma.TransactionClient | PrismaClient;

export async function refreshUserActivation(tx: Tx, userId: string): Promise<void> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    include: { personalAccount: true, businessAccount: true }
  });
  if (!user) return;
  if (["RESTRICTED", "SUSPENDED", "CLOSED"].includes(user.status)) return;

  const identityReady =
    user.accountType === "PERSONAL"
      ? Boolean(user.personalAccount)
      : Boolean(user.businessAccount?.merchantCode && user.businessAccount.kybStatus === "APPROVED");

  const status = user.emailVerifiedAt && identityReady ? "ACTIVE" : "PENDING_VERIFICATION";
  if (user.status !== status) {
    await tx.user.update({ where: { id: userId }, data: { status } });
  }
}
