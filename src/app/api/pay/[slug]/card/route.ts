import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { beginHostedCardCheckout } from "@/lib/gateway/card/payments";
import { enforceCardInitiationRateLimit } from "@/lib/gateway/card/rateLimit";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    await enforceCardInitiationRateLimit(req, `payment-link:${slug}`);
    const link = await prisma.paymentLink.findUnique({
      where: { slug },
      include: { businessAccount: { include: { user: { select: { status: true } } } } }
    });
    if (
      !link ||
      !link.isActive ||
      (link.expiresAt && link.expiresAt <= new Date()) ||
      link.businessAccount.kybStatus !== "APPROVED" ||
      !link.businessAccount.merchantCode ||
      link.businessAccount.user.status !== "ACTIVE"
    ) {
      return apiError(404, "PAYMENT_LINK_UNAVAILABLE", "This payment request is no longer available.");
    }

    const defaultExpiry = new Date(Date.now() + 30 * 60_000);
    const expiresAt = link.expiresAt && link.expiresAt < defaultExpiry
      ? link.expiresAt
      : defaultExpiry;
    const checkout = await prisma.checkoutSession.create({
      data: {
        businessAccountId: link.businessAccountId,
        amount: link.amount,
        currencyCode: link.currencyCode,
        successUrl: `/pay/${encodeURIComponent(link.slug)}`,
        cancelUrl: `/pay/${encodeURIComponent(link.slug)}`,
        expiresAt
      }
    });

    const result = await beginHostedCardCheckout({ checkoutSessionId: checkout.id });
    return apiSuccess({
      checkout_id: checkout.id,
      transaction_id: result.transactionId,
      reference: result.reference,
      provider: result.providerKey,
      redirect_url: result.redirectUrl
    }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
