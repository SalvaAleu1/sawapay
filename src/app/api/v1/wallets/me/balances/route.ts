import { NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/apiAuth";
import { getWalletBalances } from "@/lib/ledger";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticateApiRequest(req);
    const balances = await getWalletBalances(ctx.developerUserId);

    return apiSuccess(
      balances.map((b) => ({
        currency: b.currencyCode,
        balance: b.balance.toString(),
        updatedAt: b.updatedAt
      }))
    );
  } catch (err) {
    return handleApiError(err);
  }
}
