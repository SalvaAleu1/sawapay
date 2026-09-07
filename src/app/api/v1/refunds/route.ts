import { NextRequest } from "next/server";
import { authenticateApiRequest, requireScope } from "@/lib/apiAuth";
import { withIdempotency } from "@/lib/idempotency";
import { refundMerchantPayment } from "@/lib/refunds";
import { refundRequestSchema } from "@/lib/validation";
import { apiError, apiSuccess, handleApiError } from "@/lib/apiResponse";

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticateApiRequest(req);
    requireScope(ctx, "payments:write");
    const key = req.headers.get("idempotency-key");
    if (!key) {
      return apiError(400, "IDEMPOTENCY_KEY_REQUIRED", "Refund requests require an Idempotency-Key header.");
    }
    const body = await req.json();
    const parsed = refundRequestSchema.parse({
      originalTransactionId: body.transaction_id,
      amount: body.amount,
      reason: body.reason
    });
    const result = await withIdempotency({
      key,
      endpoint: "POST /api/v1/refunds",
      applicationId: ctx.applicationId,
      requestBody: body
    }, async () => {
      const refund = await refundMerchantPayment({
        businessOwnerUserId: ctx.developerUserId,
        originalTransactionId: parsed.originalTransactionId,
        amount: parsed.amount,
        reason: parsed.reason,
        idempotencyKey: "api-refund:" + ctx.applicationId + ":" + key
      });
      return {
        status: 201,
        body: {
          id: refund.transactionId,
          reference: refund.reference,
          status: refund.status,
          amount: refund.amount,
          currency: refund.currencyCode,
          original_transaction_id: refund.originalTransactionId,
          remaining_refundable: refund.remainingRefundable
        }
      };
    });
    return apiSuccess(result.body, result.status);
  } catch (error) {
    return handleApiError(error);
  }
}
