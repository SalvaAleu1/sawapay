export type ErrorMetadata = Readonly<Record<string, string | number | boolean | null>>;

export class SawaPayError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly retryable: boolean;
  readonly metadata?: ErrorMetadata;

  constructor(options: {
    code: string;
    message: string;
    statusCode?: number;
    retryable?: boolean;
    metadata?: ErrorMetadata;
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "SawaPayError";
    this.code = options.code;
    this.statusCode = options.statusCode ?? 400;
    this.retryable = options.retryable ?? false;
    this.metadata = options.metadata;
  }
}

export function invariant(
  condition: unknown,
  code: string,
  message: string,
  statusCode = 500
): asserts condition {
  if (!condition) throw new SawaPayError({ code, message, statusCode });
}
