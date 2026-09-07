import { NextRequest } from "next/server";
import { deliverPendingWebhooks } from "@/lib/webhooks/delivery";
import { apiError, apiSuccess, handleApiError } from "@/lib/apiResponse";

export async function POST(req: NextRequest) {
  try {
    const expected = process.env.WEBHOOK_DELIVERY_SECRET;
    if (!expected || req.headers.get("authorization") !== `Bearer ${expected}`) {
      return apiError(401, "UNAUTHORIZED", "Invalid webhook delivery credential.");
    }
    const results = await deliverPendingWebhooks(50);
    return apiSuccess({ processed: results.length, delivered: results.filter((r) => r.delivered).length });
  } catch (error) {
    return handleApiError(error);
  }
}
