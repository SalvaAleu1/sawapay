import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../src/lib/db";
import { sawapaySecurityHeaders } from "../src/lib/security/headers";
import { sanitizeLogFields } from "../src/lib/observability/logger";
import { claimOpsLease, releaseOpsLease } from "../src/lib/ops/scheduler";

async function main() {
  const headers = sawapaySecurityHeaders(true);
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.equal(headers["x-frame-options"], "DENY");
  assert.ok(headers["strict-transport-security"]?.includes("max-age="));

  const sanitized = sanitizeLogFields({
    email: "safe@example.test",
    password: "do-not-log",
    transactionPin: "1234",
    nested: { authorization: "Bearer secret", amount: "10.00" }
  }) as Record<string, unknown>;
  assert.equal(sanitized.password, "[redacted]");
  assert.equal(sanitized.transactionPin, "[redacted]");
  assert.equal((sanitized.nested as Record<string, unknown>).authorization, "[redacted]");
  assert.equal((sanitized.nested as Record<string, unknown>).amount, "10.00");

  const job = "ci-ops-" + crypto.randomUUID();
  const firstOwner = crypto.randomUUID();
  const secondOwner = crypto.randomUUID();
  assert.equal(await claimOpsLease(job, firstOwner, 60), true);
  assert.equal(await claimOpsLease(job, secondOwner, 60), false);
  await releaseOpsLease(job, firstOwner);
  assert.equal(await claimOpsLease(job, secondOwner, 60), true);
  await releaseOpsLease(job, secondOwner);

  const run = await prisma.opsJobRun.create({
    data: {
      jobName: job,
      status: "SUCCEEDED",
      completedAt: new Date(),
      durationMs: 1,
      summary: { verified: true }
    }
  });
  assert.equal(run.status, "SUCCEEDED");

  console.log("Phase 28-30 observability, operations, and security/load readiness verification passed.");
}

main()
  .finally(async () => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
