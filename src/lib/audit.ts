import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";

type Tx = Prisma.TransactionClient | PrismaClient;

export async function writeAuditLog(
  params: {
    actorType: "admin" | "user" | "system" | "api";
    actorId?: string;
    adminUserId?: string;
    action: string;
    targetType?: string;
    targetId?: string;
    metadata?: Record<string, unknown>;
  },
  tx: Tx = prisma
) {
  await tx.auditLog.create({
    data: {
      actorType: params.actorType,
      actorId: params.actorId,
      adminUserId: params.adminUserId,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      metadata: params.metadata as Prisma.InputJsonValue | undefined
    }
  });
}
