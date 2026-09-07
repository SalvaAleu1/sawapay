import { auditFinancialIntegrity } from "../src/lib/ops/integrity";

async function main() {
  const report = await auditFinancialIntegrity();
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
