import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const database = process.env.DIRECT_URL;
const input = process.argv[2];
if (!database) {
  console.error("DIRECT_URL is required for database restore.");
  process.exit(1);
}
if (!input || !existsSync(input)) {
  console.error("Usage: npm run db:restore -- <backup.dump>");
  process.exit(1);
}
if (process.env.ALLOW_DATABASE_RESTORE !== "YES") {
  console.error("Restore blocked. Set ALLOW_DATABASE_RESTORE=YES for this one restore operation.");
  process.exit(1);
}
if (
  process.env.SAWAPAY_ENVIRONMENT === "production" &&
  process.env.PRODUCTION_RESTORE_CONFIRMATION !== "RESTORE_SAWAPAY_PRODUCTION"
) {
  console.error("Production restore blocked. Set PRODUCTION_RESTORE_CONFIRMATION=RESTORE_SAWAPAY_PRODUCTION.");
  process.exit(1);
}

const env = { ...process.env, PGDATABASE: database };
const verify = spawnSync("pg_restore", ["--list", input], { env, stdio: "ignore" });
if (verify.error || verify.status !== 0) {
  console.error("Restore blocked because the backup archive could not be validated.");
  process.exit(1);
}

const restore = spawnSync(
  "pg_restore",
  [
    "--clean",
    "--if-exists",
    "--no-owner",
    "--no-privileges",
    "--single-transaction",
    "--exit-on-error",
    "--dbname",
    database,
    input
  ],
  { env, stdio: "inherit" }
);
if (restore.error) {
  console.error("Unable to execute pg_restore. Install the PostgreSQL client tools first.");
  console.error(restore.error.message);
  process.exit(1);
}
if (restore.status !== 0) process.exit(restore.status ?? 1);

console.log("Database restore completed from " + input + ". Run migrations and npm run ops:integrity before reopening traffic.");
