import { NextRequest } from "next/server";
import { authenticateApiRequest, requireScope } from "@/lib/apiAuth";
import { withIdempotency } from "@/lib/idempotency";
import { payMerchant } from "@/lib/ledger";
import { payMerchantSchema } from "@/lib/validation";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";

const apiPaymentSchema = payMerchantSchema.omit({ pin: true });

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticateApiRequest(req);
    requireScope(ctx, "payments:write");

    const body = await req.json();
    const parsed = apiPaymentSchema.parse(body);

    const result = await withIdempotency(
      {
        key: req.headers.get("idempotency-key"),
        endpoint: "POST /api/v1/payments",
        applicationId: ctx.applicationId,
        requestBody: body
      },
      async () => {
        const payment = await payMerchant({
          payerUserId: ctx.developerUserId,
          merchantCode: parsed.merchantCode,
          currencyCode: parsed.currencyCode,
          amount: parsed.amount,
          description: parsed.description
        });
        return { status: 201, body: payment };
      }
    );

    return apiSuccess(result.body, result.status);
  } catch (err) {
    return handleApiError(err);
  }
}
