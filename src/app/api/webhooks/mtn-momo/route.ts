import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { refreshProviderMovement } from "@/lib/providers/sync";

async function handle(req: NextRequest) {
  const url = new URL(req.url);
  const reference = url.searchParams.get("reference");

  if (!reference) {
    return NextResponse.json(
      { success: false, error: { code: "BAD_CALLBACK", message: "Missing provider reference." } },
      { status: 400 }
    );
  }

  const movement = await prisma.providerMovement.findFirst({
    where: { providerKey: "mtn_momo", providerReference: reference }
  });
  if (!movement) {
    return NextResponse.json(
      { success: false, error: { code: "NOT_FOUND", message: "Unknown provider reference." } },
      { status: 404 }
    );
  }

  // MTN callbacks are only a wake-up signal. SawaPay independently queries
  // MTN's status API before confirming or reversing any ledger movement.
  const refreshed = await refreshProviderMovement(movement.transactionId, {
    callbackReceived: true
  });

  return NextResponse.json({
    success: true,
    data: {
      received: true,
      transactionId: movement.transactionId,
      providerStatus: refreshed.providerStatus
    }
  });
}

export const POST = handle;
export const PUT = handle;
