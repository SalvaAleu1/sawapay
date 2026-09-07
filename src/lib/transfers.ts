import "server-only";
import { prisma } from "@/lib/db";
import { positiveMoney } from "@/lib/core/money";
import { LedgerError } from "@/lib/financial/errors";
import { resolvePaymentIdentity } from "@/lib/identity/paymentIdentity";
import { calculatePricingQuote, applyPricingCharge } from "@/lib/pricing/engine";

export async function previewInternalTransfer(args: {
  senderUserId: string;
  recipientAccountNumber: string;
  currencyCode: string;
  amount: string | number;
}) {
  const amount = positiveMoney(args.amount, args.currencyCode);

  return prisma.$transaction(async (tx) => {
    const sender = await tx.user.findUnique({
      where: { id: args.senderUserId },
      include: {
        personalAccount: true,
        businessAccount: true,
        wallets: { include: { balances: true } }
      }
    });
    if (!sender || sender.status !== "ACTIVE") {
      throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Sender account is not active.");
    }

    const recipient = await resolvePaymentIdentity(args.recipientAccountNumber, tx);
    if (recipient.kind !== "PERSONAL") {
      throw new LedgerError("INVALID_RECIPIENT", "Internal transfer recipient must use an SP account number.");
    }
    if (recipient.userId === sender.id) {
      throw new LedgerError("INVALID_RECIPIENT", "Cannot send money to yourself.");
    }
    if (!sender.countryCode || !recipient.countryCode) {
      throw new LedgerError(
        "COUNTRY_DATA_REQUIRED",
        "Verified country information is required before sending money."
      );
    }

    const senderIdentifier =
      sender.personalAccount?.accountNumber ?? sender.businessAccount?.merchantCode;
    if (!senderIdentifier) {
      throw new LedgerError(
        "PAYMENT_IDENTITY_REQUIRED",
        "Sender does not yet have a verified SawaPay payment identifier."
      );
    }

    const classification =
      sender.countryCode === recipient.countryCode ? "DOMESTIC" : "CROSS_BORDER";
    const operation =
      classification === "DOMESTIC"
        ? "STANDARD_TRANSFER"
        : "CROSS_BORDER_TRANSFER";

    const quote = await calculatePricingQuote(tx, {
      operation,
      currencyCode: args.currencyCode,
      amount,
      countryCode: sender.countryCode,
      riskScore: 0
    });
    const charge = applyPricingCharge(quote);

    const balance =
      sender.wallets[0]?.balances.find((item) => item.currencyCode === args.currencyCode)
        ?.balance ?? null;

    return {
      senderIdentifier,
      recipient: {
        accountNumber: recipient.identifier,
        displayName: recipient.displayName,
        countryCode: recipient.countryCode
      },
      classification,
      currencyCode: args.currencyCode,
      amount: amount.toString(),
      estimatedFeeAmount: quote.feeAmount.toString(),
      estimatedTotalDebit: charge.totalDebit.toString(),
      recipientAmount: charge.recipientAmount.toString(),
      availableBalance: balance?.toString() ?? "0",
      pricing: {
        effectiveFeeBps: quote.effectiveFeeBps,
        chargeMode: quote.chargeMode,
        estimateOnly: true,
        note: "Final pricing can include transaction-time risk adjustments."
      }
    };
  });
}
