const base = process.env.SECURITY_TARGET_URL?.replace(/\/$/, "");
if (!base) {
  console.error("SECURITY_TARGET_URL is required, for example https://staging.sawapay.example");
  process.exit(1);
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

const health = await fetch(base + "/api/health", { redirect: "manual" });
expect(health.status === 200 || health.status === 503, "Health endpoint returned unexpected status " + health.status);
expect(health.headers.get("x-content-type-options") === "nosniff", "Missing nosniff header.");
expect(health.headers.get("x-frame-options") === "DENY", "Missing DENY frame header.");
expect(Boolean(health.headers.get("referrer-policy")), "Missing Referrer-Policy.");
expect(Boolean(health.headers.get("permissions-policy")), "Missing Permissions-Policy.");
expect(Boolean(health.headers.get("x-sawapay-request-id")), "Missing SawaPay request correlation ID.");
expect(!health.headers.get("x-powered-by"), "Technology disclosure header x-powered-by must be disabled.");
if (base.startsWith("https://")) {
  expect(Boolean(health.headers.get("strict-transport-security")), "Missing HSTS on HTTPS target.");
}

const unauthenticatedOps = await fetch(base + "/api/internal/ops-cycle", {
  method: "POST",
  redirect: "manual"
});
expect(unauthenticatedOps.status === 401, "Internal operations endpoint must reject unauthenticated requests.");

const readiness = await fetch(base + "/api/readiness", { redirect: "manual" });
expect(readiness.status === 200 || readiness.status === 503, "Readiness endpoint returned unexpected status.");
const body = await readiness.json();
expect(body && body.service === "sawapay" && Array.isArray(body.checks), "Readiness response shape is invalid.");
expect(!JSON.stringify(body).match(/secret|password|api.?key/i), "Readiness response appears to expose sensitive configuration names.");

console.log("Security smoke checks passed for " + base);
