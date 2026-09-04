import { prisma } from "@/lib/db";

export async function getDashboardSnapshot(userId: string) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [user, balances, transactions, today] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        accountType: true,
        twoFactorEnabled: true,
        personalAccount: { select: { accountNumber: true, dailyLimitUsdEquivalent: true } },
        businessAccount: { select: { merchantCode: true, tradingName: true, legalBusinessName: true, kybStatus: true } }
      }
    }),
    prisma.walletBalance.findMany({
      where: { wallet: { userId } },
      include: { currency: true },
      orderBy: { currencyCode: "asc" }
    }),
    prisma.transaction.findMany({
      where: { OR: [{ senderUserId: userId }, { recipientUserId: userId }] },
      include: { currency: true },
      orderBy: { createdAt: "desc" },
      take: 8
    }),
    prisma.transaction.count({
      where: { OR: [{ senderUserId: userId }, { recipientUserId: userId }], createdAt: { gte: startOfDay } }
    })
  ]);

  return { user, balances, transactions, todayTransactionCount: today };
}

export function transactionDirection(userId: string, senderUserId: string | null) {
  return senderUserId === userId ? "out" : "in";
}
