import { NextRequest } from "next/server";
import { authenticateApiRequest, requireScope } from "@/lib/apiAuth";
import { prisma } from "@/lib/db";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticateApiRequest(req);
    requireScope(ctx, "transactions:read");
    const url = new URL(req.url);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 25), 1), 100);
    const cursor = url.searchParams.get("cursor");
    const rows = await prisma.transaction.findMany({ where: { OR: [{ senderUserId: ctx.developerUserId }, { recipientUserId: ctx.developerUserId }] }, include: { currency: true }, orderBy: { createdAt: "desc" }, take: limit + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    const hasMore = rows.length > limit;
    const data = rows.slice(0, limit).map((tx) => ({ id: tx.id, reference: tx.reference, type: tx.type, status: tx.status, amount: tx.amount.toString(), feeAmount: tx.feeAmount.toString(), currency: tx.currencyCode, description: tx.description, createdAt: tx.createdAt.toISOString(), completedAt: tx.completedAt?.toISOString() ?? null }));
    return apiSuccess({ data, nextCursor: hasMore ? data[data.length - 1]?.id ?? null : null });
  } catch (error) { return handleApiError(error); }
}
