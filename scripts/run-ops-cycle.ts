import { prisma } from "../src/lib/db";
import { runOperationsCycle } from "../src/lib/ops/scheduler";

async function main() {
  const result = await runOperationsCycle();
  console.log(JSON.stringify(result, null, 2));
  if (!result.skipped && result.status === "FAILED") process.exitCode = 1;
}

main()
  .finally(async () => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
