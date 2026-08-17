import { NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/apiAuth";
import { prisma } from "@/lib/db";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticateApiRequest(req);

    const user = await prisma.user.findUnique({
      where: { id: ctx.developerUserId },
      include: {
        personalAccount: true,
        businessAccount: true,
        kycSubmissions: { orderBy: { submittedAt: "desc" }, take: 1 }
      }
    });

    if (!user) return apiSuccess({ error: "not_found" }, 404);

    return apiSuccess({
      id: user.id,
      fullName: user.fullName,
      accountType: user.accountType,
      status: user.status,
      accountNumber: user.personalAccount?.accountNumber ?? null,
      merchantCode: user.businessAccount?.merchantCode ?? null,
      kycStatus: user.kycSubmissions[0]?.status ?? "NOT_STARTED"
    });
  } catch (err) {
    return handleApiError(err);
  }
}