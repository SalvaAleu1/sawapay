import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const started = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, service: "sawapay", database: "ok", latencyMs: Date.now() - started, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error("healthcheck.database_failed", error);
    return NextResponse.json({ ok: false, service: "sawapay", database: "unavailable", timestamp: new Date().toISOString() }, { status: 503 });
  }
}
