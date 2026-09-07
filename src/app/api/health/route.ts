import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { log } from "@/lib/observability/logger";

export async function GET(req: NextRequest) {
  const started = Date.now();
  const requestId = req.headers.get("x-sawapay-request-id") ?? undefined;
  try {
    await prisma.$queryRawUnsafe("SELECT 1");
    const latencyMs = Date.now() - started;
    log.info("health.ok", { requestId, latencyMs });
    return NextResponse.json({
      ok: true,
      service: "sawapay",
      database: "ok",
      latencyMs,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    log.error("health.database_failed", { requestId, error });
    return NextResponse.json({
      ok: false,
      service: "sawapay",
      database: "unavailable",
      timestamp: new Date().toISOString()
    }, { status: 503 });
  }
}
