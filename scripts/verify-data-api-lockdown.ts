import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";

async function main() {
  const rows = await prisma.$queryRaw<Array<{ tablename: string; rowsecurity: boolean }>>`
    SELECT c.relname::text AS tablename, c.relrowsecurity AS rowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
    ORDER BY c.relname
  `;
  assert.ok(rows.length > 0);
  const unprotected = rows.filter((row) => !row.rowsecurity);
  assert.equal(unprotected.length, 0, "RLS disabled: " + unprotected.map((row) => row.tablename).join(", "));
  console.log("Supabase Data API lockdown verification passed for " + rows.length + " public tables.");
}

main()
  .finally(async () => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
