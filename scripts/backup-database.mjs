import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

const database = process.env.DIRECT_URL;
if (!database) {
  console.error("DIRECT_URL is required for database backup.");
  process.exit(1);
}

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const output = process.argv[2] || path.join("backups", "sawapay-" + timestamp + ".dump");
mkdirSync(path.dirname(output), { recursive: true });

const env = { ...process.env, PGDATABASE: database };
const backup = spawnSync(
  "pg_dump",
  ["--format=custom", "--no-owner", "--no-privileges", "--file", output],
  { env, stdio: "inherit" }
);
if (backup.error) {
  console.error("Unable to execute pg_dump. Install the PostgreSQL client tools first.");
  console.error(backup.error.message);
  process.exit(1);
}
if (backup.status !== 0) process.exit(backup.status ?? 1);

const verify = spawnSync("pg_restore", ["--list", output], { env, stdio: "ignore" });
if (verify.error || verify.status !== 0) {
  console.error("Backup was created but pg_restore could not validate the archive.");
  process.exit(1);
}

console.log("Verified database backup created at " + output);
