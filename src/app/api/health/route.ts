import { NextRequest, NextResponse } from "next/server";
import { log } from "@/lib/observability/logger";

export async function GET(req: NextRequest) {
  const started = Date.now();
  const requestId = req.headers.get("x-sawapay-request-id") ?? undefined;

  try {
    // Import lazily so configuration/Prisma boot errors are reported as a
    // structured health response instead of a generic Worker 500.
    const { prisma } = await import("@/lib/db");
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
    const message = error instanceof Error ? error.message : String(error);
    const configuration =
      message.startsWith("Invalid SawaPay server configuration:")
        ? message.slice("Invalid SawaPay server configuration:".length).trim()
        : undefined;

    log.error("health.database_failed", { requestId, error });

    return NextResponse.json(
      {
        ok: false,
        service: "sawapay",
        database: "unavailable",
        ...(configuration ? { configuration } : {}),
        timestamp: new Date().toISOString()
      },
      { status: 503 }
    );
  }
}
