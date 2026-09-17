import "server-only";
import { prisma } from "@/lib/db";
import { auditCardGatewayIntegrity } from "@/lib/gateway/card/reconciliation";

export type IntegritySeverity = "critical" | "warning";

export interface IntegrityFinding {
  code: string;
  severity: IntegritySeverity;
  count: number;
  message: string;
  sampleIds?: string[];
}

export interface FinancialIntegrityReport {
  ok: boolean;
  criticalCount: number;
  warningCount: number;
  findings: IntegrityFinding[];
  checkedAt: string;
}

interface IdRow { id: string; }
interface JournalRow { journalId: string; }
interface RefundRow { originalTransactionId: string; }

export async function auditFinancialIntegrity(): Promise<FinancialIntegrityReport> {
  const findings: IntegrityFinding[] = [];

  const negativeBuckets = await prisma.walletBalance.findMany({
    where: {
      OR: [
        { balance: { lt: 0 } },
        { pendingBalance: { lt: 0 } },
        { reservedBalance: { lt: 0 } }
      ]
    },
    select: { id: true },
    take: 100
  });
  if (negativeBuckets.length) {
    findings.push({
      code: "NEGATIVE_WALLET_BUCKET",
      severity: "critical",
      count: negativeBuckets.length,
      message: "One or more wallet balance buckets are negative.",
      sampleIds: negativeBuckets.map((row) => row.id)
    });
  }

  const nonPositiveTransactions = await prisma.$queryRawUnsafe<IdRow[]>(
    'SELECT "id" FROM "Transaction" WHERE "amount" <= 0 LIMIT 100'
  );
  if (nonPositiveTransactions.length) {
    findings.push({
      code: "NON_POSITIVE_TRANSACTION_AMOUNT",
      severity: "critical",
      count: nonPositiveTransactions.length,
      message: "Transactions with zero or negative principal were found.",
      sampleIds: nonPositiveTransactions.map((row) => row.id)
    });
  }

  const unbalancedJournals = await prisma.$queryRawUnsafe<JournalRow[]>(
    'SELECT je."id" AS "journalId" ' +
    'FROM "JournalEntry" je ' +
    'JOIN "JournalLine" jl ON jl."journalEntryId" = je."id" ' +
    'JOIN "LedgerAccount" la ON la."id" = jl."ledgerAccountId" ' +
    'WHERE je."status" = \'POSTED\' ' +
    'GROUP BY je."id", la."currencyCode" ' +
    'HAVING SUM(CASE WHEN jl."direction" = \'DEBIT\' THEN jl."amount" ELSE 0 END) <> ' +
    'SUM(CASE WHEN jl."direction" = \'CREDIT\' THEN jl."amount" ELSE 0 END) ' +
    'LIMIT 100'
  );
  if (unbalancedJournals.length) {
    findings.push({
      code: "UNBALANCED_POSTED_JOURNAL",
      severity: "critical",
      count: unbalancedJournals.length,
      message: "Posted general-ledger journals are not balanced by currency.",
      sampleIds: unbalancedJournals.map((row) => row.journalId)
    });
  }

  const emptyPostedJournals = await prisma.$queryRawUnsafe<IdRow[]>(
    'SELECT je."id" FROM "JournalEntry" je ' +
    'LEFT JOIN "JournalLine" jl ON jl."journalEntryId" = je."id" ' +
    'WHERE je."status" = \'POSTED\' ' +
    'GROUP BY je."id" HAVING COUNT(jl."id") < 2 LIMIT 100'
  );
  if (emptyPostedJournals.length) {
    findings.push({
      code: "INCOMPLETE_POSTED_JOURNAL",
      severity: "critical",
      count: emptyPostedJournals.length,
      message: "Posted journals with fewer than two lines were found.",
      sampleIds: emptyPostedJournals.map((row) => row.id)
    });
  }

  const overRefunds = await prisma.$queryRawUnsafe<RefundRow[]>(
    'SELECT r."originalTransactionId" ' +
    'FROM "Refund" r JOIN "Transaction" t ON t."id" = r."originalTransactionId" ' +
    'GROUP BY r."originalTransactionId", t."amount" ' +
    'HAVING SUM(r."amount") > t."amount" LIMIT 100'
  );
  if (overRefunds.length) {
    findings.push({
      code: "OVER_REFUNDED_PAYMENT",
      severity: "critical",
      count: overRefunds.length,
      message: "Refund principal exceeds the original merchant payment.",
      sampleIds: overRefunds.map((row) => row.originalTransactionId)
    });
  }

  const cardIntegrity = await auditCardGatewayIntegrity(100);
  if (cardIntegrity.exceptions.length) {
    findings.push({
      code: "CARD_GATEWAY_INTEGRITY_EXCEPTION",
      severity: "critical",
      count: cardIntegrity.exceptions.length,
      message: "Card transactions contain provider, journal, or pricing-state inconsistencies.",
      sampleIds: cardIntegrity.exceptions.map((item) => item.transactionId)
    });
  }

  const staleCutoff = new Date(Date.now() - 30 * 60_000);
  const [staleProcessing, staleProviderMovements] = await Promise.all([
    prisma.transaction.count({
      where: { status: "PROCESSING", updatedAt: { lt: staleCutoff } }
    }),
    prisma.providerMovement.count({
      where: { status: { in: ["PENDING", "PROCESSING"] }, updatedAt: { lt: staleCutoff } }
    })
  ]);
  if (staleProcessing) {
    findings.push({
      code: "STALE_PROCESSING_TRANSACTION",
      severity: "warning",
      count: staleProcessing,
      message: "Transactions have remained PROCESSING for more than 30 minutes."
    });
  }
  if (staleProviderMovements) {
    findings.push({
      code: "STALE_PROVIDER_MOVEMENT",
      severity: "warning",
      count: staleProviderMovements,
      message: "External provider movements have remained pending for more than 30 minutes."
    });
  }

  const criticalCount = findings
    .filter((finding) => finding.severity === "critical")
    .reduce((sum, finding) => sum + finding.count, 0);
  const warningCount = findings
    .filter((finding) => finding.severity === "warning")
    .reduce((sum, finding) => sum + finding.count, 0);

  return {
    ok: criticalCount === 0,
    criticalCount,
    warningCount,
    findings,
    checkedAt: new Date().toISOString()
  };
}
