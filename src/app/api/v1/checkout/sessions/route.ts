import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { authenticateApiRequest, requireScope } from "@/lib/apiAuth";
import { apiSuccess, handleApiError, apiError } from "@/lib/apiResponse";
import { positiveMoney } from "@/lib/core/money";

const createCheckoutSchema = z.object({
  amount: z.union([z.string(), z.number()]),
  currency: z.string().trim().length(3).transform((v) => v.toUpperCase()),
  success_url: z.string().url().optional(),
  cancel_url: z.string().url().optional(),
  expires_in_minutes: z.number().int().min(5).max(1440).optional()
});

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateApiRequest(req);
    requireScope(auth, "payments:write");
    const body = createCheckoutSchema.parse(await req.json());
    const amount = positiveMoney(body.amount, body.currency);

    const business = await prisma.businessAccount.findUnique({ where: { userId: auth.developerUserId } });
    if (!business || business.kybStatus !== "APPROVED" || !business.merchantCode) {
      return apiError(403, "MERCHANT_NOT_ACTIVE", "An approved SawaPay business account is required for checkout.");
    }
    const currency = await prisma.currency.findUnique({ where: { code: body.currency } });
    if (!currency?.isActive) return apiError(422, "UNSUPPORTED_CURRENCY", "This currency is not active for SawaPay checkout.");

    const expiresAt = new Date(Date.now() + (body.expires_in_minutes ?? 30) * 60_000);
    const session = await prisma.checkoutSession.create({
      data: {
        applicationId: auth.applicationId,
        businessAccountId: business.id,
        amount,
        currencyCode: body.currency,
        successUrl: body.success_url,
        cancelUrl: body.cancel_url,
        expiresAt
      }
    });
    const baseUrl = (process.env.APP_URL || req.nextUrl.origin).replace(/\/$/, "");
    return apiSuccess({
      id: session.id,
      status: session.status,
      amount: session.amount.toString(),
      currency: session.currencyCode,
      checkout_url: `${baseUrl}/checkout/${session.id}`,
      expires_at: session.expiresAt.toISOString()
    }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
