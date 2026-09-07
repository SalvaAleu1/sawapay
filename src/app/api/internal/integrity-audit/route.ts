import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { auditFinancialIntegrity } from "@/lib/ops/integrity";

function authorized(req: NextRequest) {
  const expected = process.env.OPS_AUDIT_SECRET?.trim();
  const supplied = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!expected || expected.length < 32 || supplied.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ success: false, error: { code: "UNAUTHORIZED", message: "Invalid operations credential." } }, { status: 401 });
  }
  const report = await auditFinancialIntegrity();
  return NextResponse.json(
    { success: report.ok, data: report },
    { status: report.ok ? 200 : 503 }
  );
}
