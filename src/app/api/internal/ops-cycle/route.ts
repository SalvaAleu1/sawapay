import { NextRequest, NextResponse } from "next/server";
import { verifyInternalBearer } from "@/lib/security/internalAuth";
import { runOperationsCycle } from "@/lib/ops/scheduler";

export async function POST(req: NextRequest) {
  if (!verifyInternalBearer(req, process.env.OPS_SCHEDULER_SECRET)) {
    return NextResponse.json(
      { success: false, error: { code: "UNAUTHORIZED", message: "Invalid scheduler credential." } },
      { status: 401 }
    );
  }

  try {
    const result = await runOperationsCycle();
    if (result.skipped) {
      return NextResponse.json({ success: true, data: result }, { status: 200 });
    }
    const unhealthy = result.status === "FAILED";
    return NextResponse.json(
      { success: !unhealthy, data: result },
      { status: unhealthy ? 503 : 200 }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "OPS_CYCLE_FAILED", message: "Operations cycle failed." } },
      { status: 500 }
    );
  }
}
