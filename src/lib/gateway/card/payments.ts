import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/db";
import { getServerEnv } from "@/lib/config/env";
import { generateTransactionReference } from "@/lib/accountNumber";
import { positiveMoney } from "@/lib/core/money";
import { LedgerError } from "@/lib/financial/errors";
import { assessTransactionRisk } from "@/lib/risk/engine";
import { calculatePricingQuote, persistPricingQuote } from "@/lib/pricing/engine";
import { requireHostedCardRoute } from "@/lib/gateway/card/routing";
import type { CardWebhookEvent } from "@/lib/gateway/card/types";
import {
  cardSettlementAmounts,
  getCardClearingAccount,
  getRevenueWalletId
} from "@/lib/gateway/card/accounting";
import { ensureWallet, creditAvailable } from "@/lib/financial/walletEngine";
import {
  getRevenueAccount,
  getUserWalletLiabilityAccount,
  postJournal
} from "@/lib/financial/generalLedger";
import { writeAuditLog } from "@/lib/audit";
import { enqueueApplicationEvent } from "@/lib/webhooks/delivery";
import { createNotification } from "@/lib/notifications";

function assertRiskAllowed(action: "ALLOW" | "REVIEW" | "BLOCK") {
  if (action === "BLOCK") {
    throw new LedgerError("RISK_BLOCKED", "This card payment was blocked by SawaPay risk controls.");
  }
  if (action === "REVIEW") {
    throw new LedgerError(
      "RISK_REVIEW_REQUIRED",
      "This card payment requires SawaPay compliance review before it can proceed."
    );
  }
}

function safeCardMetadata(event: CardWebhookEvent) {
  return {
    eventId: event.eventId,
    eventType: event.eventType,
    cardBrand: event.cardBrand?.slice(0, 32) || null,
    cardLast4: /^\d{4}$/.test(event.cardLast4 ?? "") ? event.cardLast4 : null
  };
}

function validateRedirectUrl(value: string) {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new LedgerError("CARD_PROVIDER_INVALID_RESPONSE", "The card provider returned an invalid redirect URL.");
  }
  const production = getServerEnv().SAWAPAY_ENVIRONMENT === "production";
  if ((production && parsed.protocol !== "https:") || (!production && !["https:", "http:"].includes(parsed.protocol))) {
    throw new LedgerError("CARD_PROVIDER_INVALID_RESPONSE", "The card provider returned an unsafe redirect URL.");
  }
  return parsed.toString();
}

export async function beginHostedCardCheckout(input: {
  checkoutSessionId: string;
  preferredProviderKey?: string | null;
}) {
  const session = await prisma.checkoutSession.findUnique({
    where: { id: input.checkoutSessionId },
    include: {
      businessAccount: {
        include: { user: { select: { id: true, status: true, countryCode: true } } }
      }
    }
  });
  if (!session) throw new LedgerError("CHECKOUT_NOT_FOUND", "Checkout session was not found.");
  if (session.expiresAt <= new Date()) {
    throw new LedgerError("CHECKOUT_EXPIRED", "This checkout session has expired.");
  }
  if (
    session.businessAccount.kybStatus !== "APPROVED" ||
    !session.businessAccount.merchantCode ||
    session.businessAccount.user.status !== "ACTIVE"
  ) {
    throw new LedgerError("MERCHANT_NOT_ACTIVE", "This merchant cannot currently accept card payments.");
  }

  const selected = await requireHostedCardRoute({
    currencyCode: session.currencyCode,
    amount: session.amount,
    merchantCountryCode:
      session.businessAccount.registrationCountry ?? session.businessAccount.user.countryCode,
    preferredProviderKey: input.preferredProviderKey
  });

  const risk = await assessTransactionRisk({
    userId: session.businessAccount.userId,
    operation: "CARD_PAYMENT",
    amount: session.amount,
    currencyCode: session.currencyCode
  });
  assertRiskAllowed(risk.action);

  const prepared = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "CheckoutSession" WHERE "id" = ${session.id} FOR UPDATE`;
      const locked = await tx.checkoutSession.findUnique({
        where: { id: session.id },
        include: { businessAccount: true }
      });
      if (!locked) throw new LedgerError("CHECKOUT_NOT_FOUND", "Checkout session was not found.");
      if (locked.expiresAt <= new Date()) {
        throw new LedgerError("CHECKOUT_EXPIRED", "This checkout session has expired.");
      }
      if (locked.status === "COMPLETED") {
        throw new LedgerError("CHECKOUT_ALREADY_PAID", "This checkout has already been paid.");
      }
      if (locked.status !== "CREATED" || locked.transactionId) {
        throw new LedgerError(
          "CARD_PAYMENT_IN_PROGRESS",
          "A payment attempt is already in progress for this checkout."
        );
      }

      const quote = await calculatePricingQuote(tx, {
        operation: "CARD_PAYMENT",
        currencyCode: locked.currencyCode,
        amount: locked.amount,
        countryCode: locked.businessAccount.registrationCountry,
        providerKey: selected.route.providerConfig.key,
        route: selected.route,
        riskScore: risk.score
      });
      const settlement = cardSettlementAmounts(locked.amount, quote.feeAmount, quote.chargeMode);
      if (selected.route.minAmount && settlement.customerCharge.lt(selected.route.minAmount)) {
        throw new LedgerError("CARD_ROUTE_UNAVAILABLE", "Card payment is below the provider's supported amount.");
      }
      if (selected.route.maxAmount && settlement.customerCharge.gt(selected.route.maxAmount)) {
        throw new LedgerError("CARD_ROUTE_UNAVAILABLE", "Card payment exceeds the provider's supported amount.");
      }

      const reference = generateTransactionReference();
      const transaction = await tx.transaction.create({
        data: {
          reference,
          idempotencyKey: `card-checkout:${locked.id}:${reference}`,
          type: "MERCHANT_PAYMENT",
          status: "PENDING",
          currencyCode: locked.currencyCode,
          amount: locked.amount,
          feeAmount: settlement.feeRevenue,
          usdEquivalentAmount: risk.amountUsd,
          description: `Hosted card checkout ${locked.id}`,
          merchantAccountId: locked.businessAccountId,
          providerKind: "CARD"
        }
      });

      await persistPricingQuote(tx, transaction.id, quote);
      await tx.riskDecision.update({
        where: { id: risk.decisionId },
        data: { transactionId: transaction.id }
      });
      await tx.routingDecision.create({
        data: {
          transactionId: transaction.id,
          paymentRouteId: selected.route.id,
          providerKey: selected.route.providerConfig.key,
          flow: "COLLECTION",
          score: selected.score,
          reason: selected.reason
        }
      });
      await tx.providerMovement.create({
        data: {
          transactionId: transaction.id,
          providerKey: selected.route.providerConfig.key,
          flow: "COLLECTION",
          requestReference: reference,
          status: "PENDING",
          providerStatus: "HOSTED_CHECKOUT_REQUESTED",
          rawResponse: {
            kind: "CARD_PAYMENT",
            checkoutSessionId: locked.id,
            customerCharge: settlement.customerCharge.toString(),
            merchantNet: settlement.merchantNet.toString(),
            chargeMode: quote.chargeMode
          }
        }
      });
      await tx.checkoutSession.update({
        where: { id: locked.id },
        data: { status: "PENDING", transactionId: transaction.id }
      });
      await writeAuditLog(
        {
          actorType: "system",
          action: "card_checkout.started",
          targetType: "Transaction",
          targetId: transaction.id,
          metadata: {
            checkoutSessionId: locked.id,
            providerKey: selected.route.providerConfig.key,
            amount: locked.amount.toString(),
            customerCharge: settlement.customerCharge.toString(),
            currency: locked.currencyCode
          }
        },
        tx
      );

      return {
        transactionId: transaction.id,
        reference,
        merchantName: locked.businessAccount.tradingName || locked.businessAccount.legalBusinessName,
        amount: settlement.customerCharge.toString(),
        currencyCode: locked.currencyCode,
        customerCharge: settlement.customerCharge.toString(),
        merchantNet: settlement.merchantNet.toString(),
        chargeMode: quote.chargeMode
      };
    },
    { isolationLevel: "Serializable" }
  );

  const baseUrl = getServerEnv().APP_URL.replace(/\/$/, "");
  try {
    const hosted = await selected.provider.createHostedCheckout({
      checkoutSessionId: session.id,
      amount: prepared.amount,
      currencyCode: prepared.currencyCode,
      merchantReference: prepared.reference,
      merchantName: prepared.merchantName,
      returnUrl: `${baseUrl}/checkout/${session.id}?card=return`,
      cancelUrl: `${baseUrl}/checkout/${session.id}?card=cancel`,
      webhookUrl: `${baseUrl}/api/webhooks/card/${encodeURIComponent(selected.provider.key)}`
    });
    const providerReference = hosted.providerReference.trim();
    if (!providerReference) {
      throw new LedgerError(
        "CARD_PROVIDER_INVALID_RESPONSE",
        "The card provider did not return a payment reference."
      );
    }
    const redirectUrl = validateRedirectUrl(hosted.redirectUrl);

    await prisma.$transaction([
      prisma.transaction.update({
        where: { id: prepared.transactionId },
        data: { providerReference }
      }),
      prisma.providerMovement.update({
        where: { transactionId: prepared.transactionId },
        data: {
          providerReference,
          providerStatus: "HOSTED_CHECKOUT_CREATED",
          rawResponse: {
            kind: "CARD_PAYMENT",
            checkoutSessionId: session.id,
            customerCharge: prepared.customerCharge,
            merchantNet: prepared.merchantNet,
            chargeMode: prepared.chargeMode,
            redirectUrl,
            providerExpiresAt: hosted.expiresAt?.toISOString() ?? null
          }
        }
      })
    ]);

    return {
      transactionId: prepared.transactionId,
      reference: prepared.reference,
      providerKey: selected.provider.key,
      redirectUrl
    };
  } catch (error) {
    const reason = error instanceof LedgerError ? error.message : "The card provider could not create a hosted checkout.";
    await prisma.$transaction(async (tx) => {
      await tx.transaction.updateMany({
        where: { id: prepared.transactionId, status: { in: ["PENDING", "PROCESSING"] } },
        data: { status: "FAILED", failureReason: reason }
      });
      await tx.providerMovement.updateMany({
        where: { transactionId: prepared.transactionId },
        data: { status: "FAILED", providerStatus: "HOSTED_CHECKOUT_FAILED" }
      });
      await tx.checkoutSession.updateMany({
        where: { id: session.id, transactionId: prepared.transactionId },
        data: { status: "CREATED", transactionId: null }
      });
      await writeAuditLog(
        {
          actorType: "system",
          action: "card_checkout.provider_failed",
          targetType: "Transaction",
          targetId: prepared.transactionId,
          metadata: { providerKey: selected.provider.key }
        },
        tx
      );
    });
    if (error instanceof LedgerError) throw error;
    throw new LedgerError("CARD_PROVIDER_ERROR", "Card payment is temporarily unavailable. Please try again.");
  }
}

export async function completeCardPaymentFromWebhook(
  providerKey: string,
  event: CardWebhookEvent
) {
  const movement = await prisma.providerMovement.findFirst({
    where: { providerKey, providerReference: event.providerReference, flow: "COLLECTION" },
    select: { transactionId: true }
  });
  if (!movement) {
    throw new LedgerError("CARD_PAYMENT_NOT_FOUND", "Card payment reference was not found.");
  }

  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Transaction" WHERE "id" = ${movement.transactionId} FOR UPDATE`;
      const transaction = await tx.transaction.findUnique({
        where: { id: movement.transactionId },
        include: { pricingQuote: true, providerMovement: true }
      });
      if (!transaction || transaction.providerKind !== "CARD" || !transaction.pricingQuote) {
        throw new LedgerError("CARD_PAYMENT_NOT_FOUND", "Card transaction is incomplete or unavailable.");
      }
      const checkout = await tx.checkoutSession.findUnique({
        where: { transactionId: transaction.id },
        include: { businessAccount: true }
      });
      if (!checkout) {
        throw new LedgerError("CHECKOUT_NOT_FOUND", "Card checkout session was not found.");
      }
      if (transaction.status === "COMPLETED") {
        return {
          outcome: "already_completed" as const,
          transaction,
          checkout,
          merchantUserId: checkout.businessAccount.userId,
          customerCharge: new Decimal(transaction.amount),
          merchantNet: new Decimal(transaction.amount)
        };
      }
      if (!transaction.providerMovement || transaction.providerMovement.providerKey !== providerKey) {
        throw new LedgerError("CARD_PROVIDER_MISMATCH", "Card provider does not match this transaction.");
      }
      if (!event.amount || !event.currencyCode) {
        throw new LedgerError(
          "CARD_WEBHOOK_INCOMPLETE",
          "Successful card webhooks must include amount and currency."
        );
      }

      const settlement = cardSettlementAmounts(
        transaction.amount,
        transaction.pricingQuote.feeAmount,
        transaction.pricingQuote.chargeMode
      );
      const providerAmount = positiveMoney(event.amount, transaction.currencyCode);
      const providerCurrency = event.currencyCode.toUpperCase();
      if (!providerAmount.eq(settlement.customerCharge) || providerCurrency !== transaction.currencyCode) {
        await tx.providerMovement.update({
          where: { transactionId: transaction.id },
          data: {
            providerStatus: "AMOUNT_OR_CURRENCY_MISMATCH",
            callbackReceivedAt: new Date(),
            rawResponse: {
              kind: "CARD_PAYMENT",
              checkoutSessionId: checkout.id,
              expectedAmount: settlement.customerCharge.toString(),
              receivedAmount: providerAmount.toString(),
              expectedCurrency: transaction.currencyCode,
              receivedCurrency: providerCurrency,
              ...safeCardMetadata(event)
            }
          }
        });
        await tx.complianceCase.create({
          data: {
            userId: checkout.businessAccount.userId,
            businessAccountId: checkout.businessAccountId,
            caseType: "FRAUD",
            status: "UNDER_REVIEW",
            riskLevel: "CRITICAL",
            title: "Card capture amount requires review",
            reason: "Acquirer capture did not match the SawaPay checkout amount or currency.",
            providerReference: event.providerReference,
            metadata: {
              transactionId: transaction.id,
              checkoutSessionId: checkout.id,
              providerKey,
              expectedAmount: settlement.customerCharge.toString(),
              receivedAmount: providerAmount.toString(),
              expectedCurrency: transaction.currencyCode,
              receivedCurrency: providerCurrency,
              eventId: event.eventId
            }
          }
        });
        await writeAuditLog(
          {
            actorType: "system",
            action: "card_payment.capture_mismatch",
            targetType: "Transaction",
            targetId: transaction.id,
            metadata: {
              providerKey,
              providerReference: event.providerReference,
              eventId: event.eventId
            }
          },
          tx
        );
        return {
          outcome: "review_required" as const,
          transaction,
          checkout,
          merchantUserId: checkout.businessAccount.userId,
          customerCharge: settlement.customerCharge,
          merchantNet: settlement.merchantNet
        };
      }

      const merchantWallet = await ensureWallet(tx, checkout.businessAccount.userId);
      await creditAvailable(tx, {
        walletId: merchantWallet.id,
        currencyCode: transaction.currencyCode,
        amount: settlement.merchantNet,
        transactionId: transaction.id
      });
      if (settlement.feeRevenue.gt(0)) {
        const revenueWalletId = await getRevenueWalletId(tx);
        await creditAvailable(tx, {
          walletId: revenueWalletId,
          currencyCode: transaction.currencyCode,
          amount: settlement.feeRevenue,
          transactionId: transaction.id
        });
      }

      const clearing = await getCardClearingAccount(tx, providerKey, transaction.currencyCode);
      const merchantLiability = await getUserWalletLiabilityAccount(
        tx,
        checkout.businessAccount.userId,
        transaction.currencyCode
      );
      const revenue = settlement.feeRevenue.gt(0)
        ? await getRevenueAccount(tx, transaction.currencyCode)
        : null;
      await postJournal(tx, {
        transactionId: transaction.id,
        description: "SawaPay card merchant payment",
        metadata: {
          checkoutSessionId: checkout.id,
          providerKey,
          providerReference: event.providerReference,
          pricingRuleId: transaction.pricingQuote.pricingRuleId,
          cardBrand: event.cardBrand?.slice(0, 32) || null,
          cardLast4: /^\d{4}$/.test(event.cardLast4 ?? "") ? event.cardLast4 : null
        },
        lines: [
          { ledgerAccountId: clearing.id, direction: "DEBIT", amount: settlement.customerCharge },
          { ledgerAccountId: merchantLiability.id, direction: "CREDIT", amount: settlement.merchantNet },
          ...(revenue
            ? [{ ledgerAccountId: revenue.id, direction: "CREDIT" as const, amount: settlement.feeRevenue }]
            : [])
        ]
      });

      const completed = await tx.transaction.update({
        where: { id: transaction.id },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          providerReference: event.providerReference,
          failureReason: null
        }
      });
      await tx.providerMovement.update({
        where: { transactionId: transaction.id },
        data: {
          status: "COMPLETED",
          providerStatus: event.eventType,
          callbackReceivedAt: new Date(),
          rawResponse: {
            kind: "CARD_PAYMENT",
            checkoutSessionId: checkout.id,
            customerCharge: settlement.customerCharge.toString(),
            merchantNet: settlement.merchantNet.toString(),
            chargeMode: transaction.pricingQuote.chargeMode,
            ...safeCardMetadata(event)
          }
        }
      });
      await tx.checkoutSession.update({
        where: { id: checkout.id },
        data: { status: "COMPLETED" }
      });
      await writeAuditLog(
        {
          actorType: "system",
          action: "card_payment.completed",
          targetType: "Transaction",
          targetId: transaction.id,
          metadata: {
            checkoutSessionId: checkout.id,
            providerKey,
            providerReference: event.providerReference,
            amount: transaction.amount.toString(),
            customerCharge: settlement.customerCharge.toString(),
            merchantNet: settlement.merchantNet.toString(),
            currency: transaction.currencyCode,
            ...safeCardMetadata(event)
          }
        },
        tx
      );

      return {
        outcome: "completed" as const,
        transaction: completed,
        checkout,
        merchantUserId: checkout.businessAccount.userId,
        customerCharge: settlement.customerCharge,
        merchantNet: settlement.merchantNet
      };
    },
    { isolationLevel: "Serializable" }
  );

  if (result.outcome === "completed") {
    if (result.checkout.applicationId) {
      await enqueueApplicationEvent({
        applicationId: result.checkout.applicationId,
        transactionId: result.transaction.id,
        eventType: "checkout.completed",
        payload: {
          checkoutSessionId: result.checkout.id,
          transactionId: result.transaction.id,
          reference: result.transaction.reference,
          amount: result.transaction.amount.toString(),
          chargedAmount: result.customerCharge.toString(),
          netSettlement: result.merchantNet.toString(),
          feeAmount: result.transaction.feeAmount.toString(),
          currency: result.transaction.currencyCode,
          status: result.transaction.status,
          paymentMethod: "card",
          provider: providerKey,
          cardBrand: event.cardBrand?.slice(0, 32) || null,
          cardLast4: /^\d{4}$/.test(event.cardLast4 ?? "") ? event.cardLast4 : null
        }
      }).catch((error) => console.error("card checkout webhook enqueue failed", error));
    }
    await createNotification({
      userId: result.merchantUserId,
      category: "transaction",
      title: "Card payment received",
      body:
        `${result.transaction.amount.toString()} ${result.transaction.currencyCode} was received by card. ` +
        `Reference ${result.transaction.reference}.`,
      email: true
    }).catch((error) => console.error("card payment notification enqueue failed", error));
  }

  return { outcome: result.outcome, transactionId: result.transaction.id };
}

export async function markCardPaymentTerminalFromWebhook(
  providerKey: string,
  event: CardWebhookEvent
) {
  const movement = await prisma.providerMovement.findFirst({
    where: { providerKey, providerReference: event.providerReference, flow: "COLLECTION" },
    include: { transaction: true }
  });
  if (!movement) {
    throw new LedgerError("CARD_PAYMENT_NOT_FOUND", "Card payment reference was not found.");
  }
  if (movement.transaction.status === "COMPLETED") {
    return { outcome: "ignored_completed" as const, transactionId: movement.transactionId };
  }

  const nextStatus = event.eventType === "PAYMENT_CANCELLED" ? "CANCELLED" : "FAILED";
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Transaction" WHERE "id" = ${movement.transactionId} FOR UPDATE`;
    const current = await tx.transaction.findUnique({ where: { id: movement.transactionId } });
    if (!current) throw new LedgerError("CARD_PAYMENT_NOT_FOUND", "Card payment was not found.");
    if (current.status === "COMPLETED") {
      return { applicationId: null as string | null, checkoutId: null as string | null };
    }
    await tx.transaction.update({
      where: { id: current.id },
      data: {
        status: nextStatus,
        failureReason: event.failureReason?.slice(0, 500) ||
          (nextStatus === "CANCELLED" ? "Card checkout was cancelled." : "Card payment failed.")
      }
    });
    await tx.providerMovement.update({
      where: { transactionId: current.id },
      data: {
        status: nextStatus,
        providerStatus: event.eventType,
        callbackReceivedAt: new Date(),
        rawResponse: {
          kind: "CARD_PAYMENT",
          failureReason: event.failureReason?.slice(0, 500) || null,
          ...safeCardMetadata(event)
        }
      }
    });
    const checkout = await tx.checkoutSession.findUnique({ where: { transactionId: current.id } });
    if (checkout) {
      await tx.checkoutSession.update({
        where: { id: checkout.id },
        data: { status: "CREATED", transactionId: null }
      });
    }
    await writeAuditLog(
      {
        actorType: "system",
        action: nextStatus === "CANCELLED" ? "card_payment.cancelled" : "card_payment.failed",
        targetType: "Transaction",
        targetId: current.id,
        metadata: {
          providerKey,
          providerReference: event.providerReference,
          eventId: event.eventId
        }
      },
      tx
    );
    return {
      applicationId: checkout?.applicationId ?? null,
      checkoutId: checkout?.id ?? null
    };
  });

  if (result.applicationId && result.checkoutId) {
    await enqueueApplicationEvent({
      applicationId: result.applicationId,
      transactionId: movement.transactionId,
      eventType: nextStatus === "CANCELLED" ? "checkout.cancelled" : "checkout.failed",
      payload: {
        checkoutSessionId: result.checkoutId,
        transactionId: movement.transactionId,
        provider: providerKey,
        status: nextStatus,
        failureReason: event.failureReason?.slice(0, 500) || null
      }
    }).catch((error) => console.error("card terminal webhook enqueue failed", error));
  }
  return { outcome: nextStatus.toLowerCase(), transactionId: movement.transactionId };
}
