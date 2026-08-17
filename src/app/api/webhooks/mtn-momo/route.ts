import { NextRequest, NextResponse } from "next/server";
import { mtnMomoProvider } from "@/lib/providers/mtnMomo";
import { confirmDeposit } from "@/lib/deposits";
import { prisma } from "@/lib/db";

/**
 * Real MTN MoMo webhook payload shape will vary depending on the
 * exact MoMo API product configured — adjust field names once
 * sandbox credentials are available and the actual callback payload
 * can be inspected. The important invariant is preserved regardless
 * of field names: the signature MUST verify before any ledger write.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-momo-signature");

  if (!mtnMomoProvider.verifyCallbackSignature(rawBody, signature)) {
    return NextResponse.json({ success: false, error: { code: "INVALID_SIGNATURE", message: "Signature verification failed" } }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as { referenceId?: string; status?: string };
  if (!payload.referenceId) {
    return NextResponse.json({ success: false, error: { code: "BAD_PAYLOAD", message: "Missing referenceId" } }, { status: 400 });
  }

  const deposit = await prisma.deposit.findFirst({ where: { providerReference: payload.referenceId } });
  if (!deposit) {
    return NextResponse.json({ success: false, error: { code: "NOT_FOUND", message: "Unknown reference" } }, { status: 404 });
  }

  if (payload.status === "SUCCESSFUL") {
    await confirmDeposit(deposit.transactionId, payload.referenceId);
  }

  return NextResponse.json({ success: true, data: { received: true } });
}
