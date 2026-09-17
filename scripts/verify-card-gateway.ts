import fs from "node:fs";
import path from "node:path";

function read(file: string) {
  if (!fs.existsSync(file)) throw new Error(`Missing required card-gateway file: ${file}`);
  return fs.readFileSync(file, "utf8");
}

function requireText(file: string, ...needles: string[]) {
  const content = read(file);
  for (const needle of needles) {
    if (!content.includes(needle)) {
      throw new Error(`${file} is missing required gateway invariant: ${needle}`);
    }
  }
  return content;
}

const schema = requireText(
  "prisma/schema.prisma",
  "CARD",
  "CARD_PAYMENT",
  "model ProviderMovement",
  "model CheckoutSession",
  "model ComplianceCase"
);
void schema;

requireText(
  "src/lib/gateway/card/types.ts",
  "createHostedCheckout",
  "createRefund",
  "parseAndVerifyWebhook",
  "DISPUTE_OPENED",
  "DISPUTE_LOST"
);
requireText(
  "src/lib/gateway/card/payments.ts",
  "requireHostedCardRoute",
  "calculatePricingQuote",
  "getCardClearingAccount",
  "postJournal",
  'event.eventType === "PAYMENT_CANCELLED"'
);
requireText(
  "src/lib/gateway/card/refunds.ts",
  "reserveAvailable",
  "consumeReservedWallet",
  "REFUND_REQUEST_OUTCOME_UNKNOWN",
  "completeCardRefundFromWebhook"
);
requireText(
  "src/lib/gateway/card/disputes.ts",
  "reserveUpToAvailable",
  "getChargebackReceivableAccount",
  "card-chargeback:",
  "ACTION_REQUIRED"
);
requireText(
  "src/lib/gateway/card/reconciliation.ts",
  "card_reconciliation.matched",
  "card_reconciliation.exception",
  "auditCardGatewayIntegrity"
);
requireText(
  "src/app/api/webhooks/card/[providerKey]/route.ts",
  "parseAndVerifyWebhook",
  "PAYMENT_SUCCEEDED",
  "REFUND_SUCCEEDED",
  "DISPUTE_OPENED"
);
requireText(
  "src/app/checkout/[id]/page.tsx",
  "getCheckoutMethodAvailability",
  "CardCheckoutButton"
);
requireText(
  "src/app/pay/[slug]/page.tsx",
  "getCheckoutMethodAvailability",
  "CardPaymentLinkButton"
);
requireText(
  "src/app/api/v1/transactions/route.ts",
  "merchantAccountId",
  'paymentMethod: tx.providerKind === "CARD"'
);
requireText(
  "src/lib/gateway/card/rateLimit.ts",
  "consumeRateLimit",
  "public_card_checkout_start"
);

// Cardholder credentials must never be modeled as SawaPay request fields.
const codeRoots = [
  "src/lib/gateway/card",
  "src/app/api/checkout",
  "src/app/api/pay",
  "src/app/api/webhooks/card",
  "src/app/checkout/[id]",
  "src/app/pay/[slug]"
];
const forbiddenFieldPatterns = [
  /\bcardNumber\b/g,
  /\bcard_number\b/g,
  /\bcvv\s*[:=]/gi,
  /\bcvc\s*[:=]/gi,
  /\bpan\s*[:=]/gi,
  /\btrackData\b/g,
  /\btrack_data\b/g
];

function collect(target: string): string[] {
  if (!fs.existsSync(target)) return [];
  const stat = fs.statSync(target);
  if (stat.isFile()) return /\.(ts|tsx)$/.test(target) ? [target] : [];
  return fs.readdirSync(target, { withFileTypes: true }).flatMap((entry) =>
    collect(path.join(target, entry.name))
  );
}

const cardFiles = Array.from(new Set(codeRoots.flatMap(collect)));
for (const file of cardFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const pattern of forbiddenFieldPatterns) {
    pattern.lastIndex = 0;
    const match = pattern.exec(content);
    if (match) {
      throw new Error(`${file} contains prohibited raw-card request field: ${match[0]}`);
    }
  }
}

console.log(`Card gateway verification passed for ${cardFiles.length} implementation files.`);
