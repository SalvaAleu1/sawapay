import { requireAdmin } from "@/lib/session";
import { getSettlementBatchInstructions } from "@/lib/bank/settlement";

function csv(value: unknown) {
  const text = String(value ?? "");
  return '"' + text.replaceAll('"', '""') + '"';
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  await requireAdmin(["SUPER_ADMIN", "SUPPORT_ADMIN"]);
  const { id } = await params;
  const batch = await getSettlementBatchInstructions(id);
  const rows = [
    ["transaction_id", "beneficiary_name", "bank_name", "bank_code", "account_number", "amount", "currency"],
    ...batch.items.map((item) => [
      item.transactionId,
      item.beneficiaryName,
      item.bankName,
      item.bankCode ?? "",
      item.accountNumber,
      item.amount,
      batch.currencyCode
    ])
  ];
  const body = rows.map((row) => row.map(csv).join(",")).join("\n");
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${batch.reference}.csv"`,
      "cache-control": "no-store"
    }
  });
}
