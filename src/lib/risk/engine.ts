import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type { PricingOperation, RiskAction, RiskMetric } from "@prisma/client";
import { prisma } from "@/lib/db";
import { positiveMoney } from "@/lib/core/money";
import { toUsdEquivalent } from "@/lib/financial/usd";

export interface RiskAssessmentInput {
  userId: string;
  operation: PricingOperation;
  amount: Decimal | string | number;
  currencyCode: string;
}

export interface RiskAssessment {
  decisionId: string;
  action: RiskAction;
  score: number;
  amountUsd: Decimal;
  reasons: Array<{
    ruleKey: string;
    metric: RiskMetric;
    observed: string;
    threshold: string;
    action: RiskAction;
  }>;
}

const severity: Record<RiskAction, number> = {
  ALLOW: 0,
  REVIEW: 1,
  BLOCK: 2
};

export async function assessTransactionRisk(
  input: RiskAssessmentInput
): Promise<RiskAssessment> {
  const amount = positiveMoney(input.amount, input.currencyCode);

  return prisma.$transaction(async (tx) => {
    const amountUsd = await toUsdEquivalent(tx, amount, input.currencyCode);
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${input.userId} FOR UPDATE`;

    const user = await tx.user.findUnique({ where: { id: input.userId } });
    if (!user) throw new Error("User not found for risk assessment.");

    const rules = await tx.riskRule.findMany({
      where: {
        isActive: true,
        OR: [{ operation: null }, { operation: input.operation }]
      },
      orderBy: [{ priority: "desc" }, { createdAt: "asc" }]
    });

    let action: RiskAction = "ALLOW";
    let score = 0;
    const reasons: RiskAssessment["reasons"] = [];
    const now = Date.now();

    for (const rule of rules) {
      let observed = new Decimal(0);

      if (rule.metric === "SINGLE_AMOUNT_USD") {
        observed = amountUsd;
      } else if (rule.metric === "FAILED_PIN_ATTEMPTS") {
        observed = new Decimal(user.pinFailedAttempts);
      } else if (rule.metric === "OPEN_HIGH_RISK_CASES") {
        const count = await tx.complianceCase.count({
          where: {
            userId: input.userId,
            riskLevel: { in: ["HIGH", "CRITICAL"] },
            status: { notIn: ["RESOLVED", "CLOSED"] }
          }
        });
        observed = new Decimal(count);
      } else if (rule.metric === "WINDOW_COUNT") {
        const since = new Date(now - (rule.windowSeconds ?? 3600) * 1000);
        const count = await tx.transaction.count({
          where: {
            senderUserId: input.userId,
            createdAt: { gte: since },
            status: { in: ["PENDING", "PROCESSING", "COMPLETED"] }
          }
        });
        observed = new Decimal(count);
      } else if (rule.metric === "WINDOW_VOLUME_USD") {
        const since = new Date(now - (rule.windowSeconds ?? 86400) * 1000);
        const volume = await tx.transaction.aggregate({
          where: {
            senderUserId: input.userId,
            createdAt: { gte: since },
            status: { in: ["PENDING", "PROCESSING", "COMPLETED"] }
          },
          _sum: { usdEquivalentAmount: true }
        });
        observed = new Decimal(volume._sum.usdEquivalentAmount ?? 0).add(amountUsd);
      }

      if (observed.gte(rule.threshold)) {
        score = Math.min(100, score + rule.scoreImpact);
        if (severity[rule.action] > severity[action]) action = rule.action;
        reasons.push({
          ruleKey: rule.key,
          metric: rule.metric,
          observed: observed.toString(),
          threshold: rule.threshold.toString(),
          action: rule.action
        });
      }
    }

    const decision = await tx.riskDecision.create({
      data: {
        userId: input.userId,
        operation: input.operation,
        action,
        score,
        amountUsd,
        reasons: JSON.parse(JSON.stringify(reasons))
      }
    });

    if (action !== "ALLOW") {
      const riskLevel = action === "BLOCK" ? "CRITICAL" : "HIGH";
      await tx.complianceCase.create({
        data: {
          userId: input.userId,
          caseType: "FRAUD",
          status: action === "BLOCK" ? "OPEN" : "UNDER_REVIEW",
          riskLevel,
          title: action === "BLOCK"
            ? "Transaction blocked by risk engine"
            : "Transaction requires risk review",
          reason: reasons.map((item) => item.ruleKey).join(", "),
          metadata: {
            riskDecisionId: decision.id,
            operation: input.operation,
            amountUsd: amountUsd.toString()
          }
        }
      });
    }

    return { decisionId: decision.id, action, score, amountUsd, reasons };
  }, { isolationLevel: "Serializable" });
}
