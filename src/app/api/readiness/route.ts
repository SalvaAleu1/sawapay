import { NextRequest, NextResponse } from "next/server";
import { getReadinessSnapshot, publicReadiness } from "@/lib/ops/readiness";
import { log } from "@/lib/observability/logger";

export async function GET(req: NextRequest) {
  const requestId = req.headers.get("x-sawapay-request-id") ?? undefined;
  const snapshot = await getReadinessSnapshot();
  const failed = snapshot.checks.filter((check) => check.status === "fail").map((check) => check.name);
  const warnings = snapshot.checks.filter((check) => check.status === "warning").map((check) => check.name);
  if (snapshot.ready) log.info("readiness.ok", { requestId, warnings });
  else log.warn("readiness.failed", { requestId, failed, warnings });
  return NextResponse.json(
    publicReadiness(snapshot),
    { status: snapshot.ready ? 200 : 503 }
  );
}
