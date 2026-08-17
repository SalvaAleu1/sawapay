import { NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/apiAuth";
import { prisma } from "@/lib/db";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";

export async function GET(req: NextRequest) {
  try {
    await authenticateApiRequest(req);

    const rates = await prisma.exchangeRate.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "desc" }
    });

    return apiSuccess(
      rates.map((r) => ({
        base: r.baseCurrencyCode,
        quote: r.quoteCurrencyCode,
        buyRate: r.buyRate.toString(),
        sellRate: r.sellRate.toString(),
        updatedAt: r.createdAt
      }))
    );
  } catch (err) {
    return handleApiError(err);
  }
}
