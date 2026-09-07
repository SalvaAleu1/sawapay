import { NextRequest, NextResponse } from "next/server";
import { refreshPendingProviderMovements } from "@/lib/providers/sync";

export async function POST(req: NextRequest) {
  const expected = process.env.PROVIDER_SYNC_SECRET;
  const supplied = req.headers.get("authorization");
  if (!expected || supplied !== `Bearer ${expected}`) {
    return NextResponse.json({ success: false }, { status: 401 });
  }

  const results = await refreshPendingProviderMovements(50);
  return NextResponse.json({
    success: true,
    data: {
      checked: results.length,
      failures: results.filter((item) => !item.ok)
    }
  });
}
