const base = process.env.LOAD_TARGET_URL?.replace(/\/$/, "");
if (!base) {
  console.error("LOAD_TARGET_URL is required, for example https://staging.sawapay.example");
  process.exit(1);
}

const path = process.env.LOAD_PATH || "/api/health";
const total = Math.max(1, Number(process.env.LOAD_REQUESTS || 200));
const concurrency = Math.max(1, Math.min(total, Number(process.env.LOAD_CONCURRENCY || 20)));
const maxP95 = Number(process.env.LOAD_MAX_P95_MS || 1500);
const maxErrorRate = Number(process.env.LOAD_MAX_ERROR_RATE || 0.01);

let cursor = 0;
const latencies = [];
let errors = 0;
const statuses = new Map();

async function worker() {
  while (true) {
    const index = cursor++;
    if (index >= total) return;
    const started = performance.now();
    try {
      const response = await fetch(base + path, { redirect: "manual", cache: "no-store" });
      latencies.push(performance.now() - started);
      statuses.set(response.status, (statuses.get(response.status) || 0) + 1);
      if (response.status >= 500) errors++;
      await response.arrayBuffer();
    } catch {
      latencies.push(performance.now() - started);
      errors++;
    }
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));
latencies.sort((a, b) => a - b);
const percentile = (p) => latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * p))] || 0;
const errorRate = errors / total;
const report = {
  target: base + path,
  requests: total,
  concurrency,
  statuses: Object.fromEntries([...statuses.entries()].sort((a,b) => a[0] - b[0])),
  errors,
  errorRate,
  latencyMs: {
    p50: Math.round(percentile(0.50)),
    p95: Math.round(percentile(0.95)),
    p99: Math.round(percentile(0.99)),
    max: Math.round(latencies[latencies.length - 1] || 0)
  },
  thresholds: { maxP95Ms: maxP95, maxErrorRate }
};
console.log(JSON.stringify(report, null, 2));

if (report.latencyMs.p95 > maxP95 || errorRate > maxErrorRate) process.exit(1);
