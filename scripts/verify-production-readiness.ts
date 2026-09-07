import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../src/lib/db";
import { consumeRateLimit } from "../src/lib/security/rateLimit";
import { auditFinancialIntegrity } from "../src/lib/ops/integrity";
import { getReadinessSnapshot } from "../src/lib/ops/readiness";

async function main() {
  const rawKey = "203.0.113.7|production-readiness-test|" + crypto.randomUUID();
  const scope = "ci.production_readiness";
  const one = await consumeRateLimit({ scope, key: rawKey, limit: 2, windowSeconds: 60 });
  const two = await consumeRateLimit({ scope, key: rawKey, limit: 2, windowSeconds: 60 });
  const three = await consumeRateLimit({ scope, key: rawKey, limit: 2, windowSeconds: 60 });

  assert.equal(one.allowed, true);
  assert.equal(two.allowed, true);
  assert.equal(three.allowed, false);
  assert.equal(three.count, 3);
  assert.ok(three.retryAfterSeconds > 0);

  const bucket = await prisma.rateLimitBucket.findFirstOrThrow({ where: { scope } });
  assert.notEqual(bucket.keyHash, rawKey);
  assert.equal(bucket.keyHash.length, 64);

  const report = await auditFinancialIntegrity();
  assert.equal(report.criticalCount, 0, JSON.stringify(report.findings));

  const readiness = await getReadinessSnapshot();
  assert.equal(readiness.checks.find((check) => check.name === "database")?.status, "ok");
  assert.notEqual(readiness.checks.find((check) => check.name === "financial_configuration")?.status, "fail");

  console.log("Phase 25-27 production readiness verification passed.");
}

main()
  .finally(async () => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
