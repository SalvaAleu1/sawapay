import { NextRequest } from "next/server";
import { verifyApiKey } from "@/lib/apiKeys";

export interface ApiAuthContext {
  applicationId: string;
  developerId: string;
  developerUserId: string;
  environment: "SANDBOX" | "PRODUCTION";
  scopes: string[];
}

export class ApiAuthError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function authenticateApiRequest(req: NextRequest): Promise<ApiAuthContext> {
  const header = req.headers.get("authorization");
  if (!header || !header.startsWith("Bearer ")) {
    throw new ApiAuthError(401, "MISSING_API_KEY", "Missing Authorization: Bearer <api key> header");
  }
  const key = header.slice("Bearer ".length).trim();
  const record = await verifyApiKey(key);
  if (!record) {
    throw new ApiAuthError(401, "INVALID_API_KEY", "The provided API key is invalid or has been revoked");
  }

  return {
    applicationId: record.applicationId,
    developerId: record.application.developerId,
    developerUserId: record.application.developer.userId,
    environment: record.environment,
    scopes: record.scopes
  };
}

export function requireScope(ctx: ApiAuthContext, scope: string) {
  if (!ctx.scopes.includes(scope)) {
    throw new ApiAuthError(403, "INSUFFICIENT_SCOPE", `This API key is missing the "${scope}" scope`);
  }
}
