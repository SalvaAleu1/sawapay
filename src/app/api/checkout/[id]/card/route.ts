import { NextRequest } from "next/server";
import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";
import { beginHostedCardCheckout } from "@/lib/gateway/card/payments";

const bodySchema = z.object({
  provider_key: z.string().trim().min(1).max(100).optional()
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const raw = await req.text();
    const body = raw ? bodySchema.parse(JSON.parse(raw)) : {};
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
