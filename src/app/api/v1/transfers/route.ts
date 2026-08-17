import { NextRequest } from "next/server";
import { authenticateApiRequest, requireScope } from "@/lib/apiAuth";
import { withIdempotency } from "@/lib/idempotency";
import { transferFunds } from "@/lib/ledger";
import { sendMoneySchema } from "@/lib/validation";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";

// Public API accepts amount/currency/recipient without the PIN field
// (server-side authorization for API calls is the API secret key
// itself, scoped per application) — but runs through the identical
// ledger engine as the web app.
const apiTransferSchema = sendMoneySchema.omit({ pin: true });

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticateApiRequest(req);
    requireScope(ctx, "transfers:write");

    const body = await req.json();
    const parsed = apiTransferSchema.parse(body);

    const result = await withIdempotency(
      {
        key: req.headers.get("idempotency-key"),
        endpoint: "POST /api/v1/transfers",
        applicationId: ctx.applicationId,
        requestBody: body
      },
      async () => {
        const transfer = await transferFunds({
          senderUserId: ctx.developerUserId,
          recipientAccountNumber: parsed.recipientAccountNumber,
          currencyCode: parsed.currencyCode,
          amount: parsed.amount,
          description: parsed.description,
          isCrossBorder: parsed.isCrossBorder
        });
        return { status: 201, body: transfer };
      }
    );

    return apiSuccess(result.body, result.status);
  } catch (err) {
    return handleApiError(err);
  }
}
