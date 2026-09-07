import "server-only";
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getServerEnv } from "@/lib/config/env";
import { refreshPendingProviderMovements } from "@/lib/providers/sync";
import { deliverPendingWebhooks } from "@/lib/webhooks/delivery";
import { deliverPendingNotifications } from "@/lib/notifications";
import { auditFinancialIntegrity } from "@/lib/ops/integrity";
import { log } from "@/lib/observability/logger";

interface LeaseRow { jobName: string; }

export async function claimOpsLease(
  jobName: string,
  owner: string,
  leaseSeconds = 240
) {
  const leaseUntil = new Date(Date.now() + leaseSeconds * 1000);
  const rows = await prisma.$queryRawUnsafe<LeaseRow[]>(
    'INSERT INTO "OpsJobLease" ("jobName","leaseOwner","leaseUntil","updatedAt") ' +
    'VALUES ($1,$2,$3,NOW()) ' +
    'ON CONFLICT ("jobName") DO UPDATE SET ' +
    '"leaseOwner"=EXCLUDED."leaseOwner","leaseUntil"=EXCLUDED."leaseUntil","updatedAt"=NOW() ' +
    'WHERE "OpsJobLease"."leaseUntil" < NOW() ' +
    'RETURNING "jobName"',
    jobName,
    owner,
    leaseUntil
  );
  return rows.length === 1;
}

export async function releaseOpsLease(jobName: string, owner: string) {
  await prisma.opsJobLease.updateMany({
    where: { jobName, leaseOwner: owner },
    data: { leaseUntil: new Date() }
  });
}

export async function runOperationsCycle() {
  const owner = crypto.randomUUID();
  const jobName = "sawapay-ops-cycle";
  const claimed = await claimOpsLease(jobName, owner);
  if (!claimed) {
    log.warn("ops.cycle.skipped", { reason: "lease_held" });
    return { skipped: true, reason: "lease_held" as const };
  }

  const started = Date.now();
  const run = await prisma.opsJobRun.create({
    data: { jobName, status: "RUNNING" }
  });

  try {
    const limit = getServerEnv().OPS_CYCLE_BATCH_SIZE;
    const providers = await refreshPendingProviderMovements(limit);
    const webhooks = await deliverPendingWebhooks(limit);
    const notifications = await deliverPendingNotifications(limit);
    const integrity = await auditFinancialIntegrity();
    const expiredRateLimits = await prisma.rateLimitBucket.deleteMany({
      where: { expiresAt: { lt: new Date() } }
    });

    const providerFailures = providers.filter((item) => !item.ok).length;
    const terminalWebhookFailures = webhooks.filter((item) => !item.delivered && item.terminal).length;
    const terminalNotificationFailures = notifications.filter((item) => !item.delivered && item.terminal).length;

    const summary = {
      providers: { checked: providers.length, failures: providerFailures },
      webhooks: { processed: webhooks.length, delivered: webhooks.filter((item) => item.delivered).length, terminalFailures: terminalWebhookFailures },
      notifications: { processed: notifications.length, delivered: notifications.filter((item) => item.delivered).length, terminalFailures: terminalNotificationFailures },
      integrity: { ok: integrity.ok, criticalCount: integrity.criticalCount, warningCount: integrity.warningCount },
      maintenance: { expiredRateLimitBucketsDeleted: expiredRateLimits.count }
    };

    const degraded =
      providerFailures > 0 ||
      terminalWebhookFailures > 0 ||
      terminalNotificationFailures > 0 ||
      integrity.warningCount > 0;
    const status = integrity.ok ? (degraded ? "DEGRADED" : "SUCCEEDED") : "FAILED";
    const durationMs = Date.now() - started;

    await prisma.opsJobRun.update({
      where: { id: run.id },
      data: {
        status,
        completedAt: new Date(),
        durationMs,
        summary: summary as Prisma.InputJsonObject
      }
    });

    const level = status === "FAILED" ? "error" : status === "DEGRADED" ? "warn" : "info";
    log[level]("ops.cycle.completed", { runId: run.id, durationMs, status, ...summary });

    return {
      skipped: false,
      runId: run.id,
      status,
      durationMs,
      summary
    };
  } catch (error) {
    const durationMs = Date.now() - started;
    const message = error instanceof Error ? error.message.slice(0, 1000) : "Unknown operations-cycle error";
    await prisma.opsJobRun.update({
      where: { id: run.id },
      data: {
        status: "FAILED",
        completedAt: new Date(),
        durationMs,
        lastError: message
      }
    });
    log.error("ops.cycle.failed", { runId: run.id, durationMs, error });
    throw error;
  } finally {
    await releaseOpsLease(jobName, owner);
  }
}
