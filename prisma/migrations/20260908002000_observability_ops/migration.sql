CREATE TABLE "OpsJobLease" (
  "jobName" TEXT NOT NULL,
  "leaseOwner" TEXT NOT NULL,
  "leaseUntil" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OpsJobLease_pkey" PRIMARY KEY ("jobName")
);

CREATE TABLE "OpsJobRun" (
  "id" TEXT NOT NULL,
  "jobName" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "durationMs" INTEGER,
  "summary" JSONB,
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OpsJobRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OpsJobRun_jobName_startedAt_idx" ON "OpsJobRun"("jobName", "startedAt");
CREATE INDEX "OpsJobRun_status_startedAt_idx" ON "OpsJobRun"("status", "startedAt");
