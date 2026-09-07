import "server-only";

type LogLevel = "debug" | "info" | "warn" | "error";
type LogFields = Record<string, unknown>;

const rank: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const sensitive = /(password|passwd|pin|secret|token|authorization|cookie|api.?key|service.?role|cvv|pan)/i;

export function sanitizeLogFields(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[depth-limited]";
  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => sanitizeLogFields(item, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = sensitive.test(key) ? "[redacted]" : sanitizeLogFields(item, depth + 1);
    }
    return out;
  }
  if (typeof value === "string" && value.length > 2000) return value.slice(0, 2000) + "…";
  return value;
}

function enabled(level: LogLevel) {
  const configured = (process.env.LOG_LEVEL || "info") as LogLevel;
  return rank[level] >= (rank[configured] ?? rank.info);
}

function write(level: LogLevel, event: string, fields: LogFields = {}) {
  if (!enabled(level)) return;
  const record = {
    timestamp: new Date().toISOString(),
    level,
    service: "sawapay",
    environment: process.env.SAWAPAY_ENVIRONMENT || "development",
    event,
    ...sanitizeLogFields(fields) as Record<string, unknown>
  };
  const line = JSON.stringify(record);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  debug: (event: string, fields?: LogFields) => write("debug", event, fields),
  info: (event: string, fields?: LogFields) => write("info", event, fields),
  warn: (event: string, fields?: LogFields) => write("warn", event, fields),
  error: (event: string, fields?: LogFields) => write("error", event, fields)
};
