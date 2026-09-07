import "server-only";
import { z } from "zod";

const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1),
  APP_URL: z.string().url(),
  AUTH_SECRET: z.string().min(32),
  ENCRYPTION_KEY: z.string().min(32),
  SAWAPAY_ENVIRONMENT: z.enum(["development", "test", "sandbox", "production"]).default("development"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  API_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(60).max(10000).default(600),
  OPS_CYCLE_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(50)
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverEnvSchema.safeParse(process.env);

  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((issue) => issue.path.join(".") || "environment")
      .join(", ");
    throw new Error(`Invalid SawaPay server configuration: ${fields}`);
  }

  cached = parsed.data;
  return cached;
}
