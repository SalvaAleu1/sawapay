import { NextRequest } from "next/server";
import { authenticateApiRequest, requireScope } from "@/lib/apiAuth";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";
import { previewInternalTransfer } from "@/lib/transfers";
import { transferPreviewSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticateApiRequest(req);
    requireScope(ctx, "transfers:write");
    const parsed = transferPreviewSchema.parse(await req.json());

    const preview = await previewInternalTransfer({
      senderUserId: ctx.developerUserId,
      recipientAccountNumber: parsed.recipientAccountNumber,
      currencyCode: parsed.currencyCode,
      amount: parsed.amount
    });

    return apiSuccess(preview);
  } catch (error) {
    return handleApiError(error);
  }
}
