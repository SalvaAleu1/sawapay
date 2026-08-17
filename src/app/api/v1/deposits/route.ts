import { NextRequest } from "next/server";
import { authenticateApiRequest, requireScope } from "@/lib/apiAuth";
import { initiateDeposit } from "@/lib/deposits";
import { depositSchema } from "@/lib/validation";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticateApiRequest(req);
    requireScope(ctx, "payments:write");

    const body = await req.json();
    const parsed = depositSchema.parse(body);

    const deposit = await initiateDeposit({ userId: ctx.developerUserId, ...parsed });
    return apiSuccess(deposit, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
