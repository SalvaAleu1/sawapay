import { getReadinessSnapshot } from "../src/lib/ops/readiness";

async function main() {
  const snapshot = await getReadinessSnapshot();
  console.log(JSON.stringify(snapshot, null, 2));
  if (!snapshot.ready) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
