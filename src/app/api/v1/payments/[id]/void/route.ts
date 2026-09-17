import { NextRequest } from "next/server";
import { authenticateApiRequest, requireScope } from "@/lib/apiAuth";
import { apiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { withIdempotency } from "@/lib/idempotency";
import { voidCardPayment } from "@/lib/gateway/card/voids";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await authenticateApiRequest(req);
    requireScope(ctx, "payments:write");
    const key = req.headers.get("idempotency-key");
    if (!key) {
      return apiError(400, "IDEMPOTENCY_KEY_REQUIRED", "Void requests require an Idempotency-Key header.");
    }
    const { id } = await params;
    const result = await withIdempotency(
      {
        key,
        endpoint: `POST /api/v1/payments/${id}/void`,
        applicationId: ctx.applicationId,
        requestBody: { transaction_id: id }
      },
      async () => {
        const payment = await voidCardPayment({
          businessOwnerUserId: ctx.developerUserId,
          transactionId: id
        });
        return { status: 200, body: payment };
      }
    );
    return apiSuccess(result.body, result.status);
  } catch (error) {
    return handleApiError(error);
  }
}
