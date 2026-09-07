import { randomBytes, randomUUID } from "crypto";

export function createInternalId(): string {
  return randomUUID();
}

export function createPublicReference(prefix: string): string {
  const normalizedPrefix = prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!normalizedPrefix) throw new Error("Reference prefix is required");
  return `${normalizedPrefix}-${randomBytes(8).toString("hex").toUpperCase()}`;
}
