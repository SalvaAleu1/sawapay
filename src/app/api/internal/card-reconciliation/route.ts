import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyInternalBearer } from "@/lib/security/internalAuth";
import { reconcileCardSettlementRecord } from "@/lib/gateway/card/reconciliation";

const recordSchema = z.object({
  provider_key: z.string().trim().min(1).max(100),
  provider_reference: z.string().trim().min(1).max(255),
  external_reference: z.string().trim().min(1).max(255),
  kind: z.enum(["PAYMENT", "REFUND"]),
  status: z.enum(["SETTLED", "REVERSED"]),
  amount: z.union([z.string(), z.number()]).transform(String),
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()),
  settled_at: z.string().datetime().nullable().optional()
});

const requestSchema = z.object({
  records: z.array(recordSchema).min(1).max(100)
});

export async function POST(req: NextRequest) {
  if (!verifyInternalBearer(req, process.env.PROVIDER_SYNC_SECRET)) {
    return NextResponse.json({ success: false }, { status: 401 });
  }
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION_ERROR", message: "Invalid card settlement records." } },
      { status: 400 }
    );
  }

  const results = [];
  for (const record of parsed.data.records) {
    results.push(await reconcileCardSettlementRecord({
      providerKey: record.provider_key,
      providerReference: record.provider_reference,
      externalReference: record.external_reference,
      kind: record.kind,
      status: record.status,
      amount: record.amount,
      currencyCode: record.currency,
      settledAt: record.settled_at ?? null
    }));
  }
  return NextResponse.json({
    success: true,
    data: {
      checked: results.length,
      matched: results.filter((item) => item.status === "MATCHED").length,
      exceptions: results.filter((item) => item.status === "EXCEPTION")
    }
  });
}
