import { NextRequest } from "next/server";
import { authenticateApiRequest, requireScope } from "@/lib/apiAuth";
import { withIdempotency } from "@/lib/idempotency";
import { initiateWithdrawal } from "@/lib/withdrawals";
import { withdrawalSchema } from "@/lib/validation";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";

const apiWithdrawalSchema = withdrawalSchema.omit({ pin: true });

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticateApiRequest(req);
    requireScope(ctx, "transfers:write");

    const body = await req.json();
    const parsed = apiWithdrawalSchema.parse(body);
    const idempotencyKey = req.headers.get("idempotency-key");

    const result = await withIdempotency(
      { key: idempotencyKey, endpoint: "POST /api/v1/withdrawals", applicationId: ctx.applicationId, requestBody: body },
      async () => {
        const withdrawal = await initiateWithdrawal({
          userId: ctx.developerUserId,
          amount: parsed.amount,
          currencyCode: parsed.currencyCode,
          channel: parsed.channel,
          destinationDetail: parsed.destinationDetail,
          providerKey: parsed.providerKey,
          beneficiaryName: parsed.beneficiaryName,
          bankName: parsed.bankName,
          bankCode: parsed.bankCode,
          idempotencyKey: idempotencyKey ?? undefined
        });
        return { status: 201, body: withdrawal };
      }
    );

    return apiSuccess(result.body, result.status);
  } catch (err) {
    return handleApiError(err);
  }
}
