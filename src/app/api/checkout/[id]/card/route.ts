import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { beginHostedCardCheckout } from "@/lib/gateway/card/payments";
import { enforceCardInitiationRateLimit } from "@/lib/gateway/card/rateLimit";

const bodySchema = z.object({
  provider_key: z.string().trim().min(1).max(100).optional()
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await enforceCardInitiationRateLimit(req, id);
    const raw = await req.text();
    let value: unknown = {};
    if (raw) {
      try {
        value = JSON.parse(raw);
      } catch {
        return apiError(400, "VALIDATION_ERROR", "Request body must be valid JSON.");
      }
    }
    const body = bodySchema.parse(value);
    const result = await beginHostedCardCheckout({
      checkoutSessionId: id,
      preferredProviderKey: body.provider_key
    });
    return apiSuccess({
      transaction_id: result.transactionId,
      reference: result.reference,
      provider: result.providerKey,
      redirect_url: result.redirectUrl
    }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
