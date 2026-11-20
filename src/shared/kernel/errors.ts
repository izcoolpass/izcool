/**
 * Application error taxonomy. `message` is user-facing pt-BR copy; `code` is the stable contract
 * for clients, logs and tests. Internal details (SQL, stack, PII) never go into an AppError.
 */
export const ERROR_CODES = [
  "VALIDATION_FAILED",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "PRECONDITION_FAILED",
  "UNAVAILABLE",
  "INTERNAL",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type FieldErrors = Record<string, string[]>;

const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_FAILED: "Confira os campos destacados e tente de novo.",
  UNAUTHENTICATED: "Sua sessão terminou. Entre de novo para continuar.",
  FORBIDDEN: "Você não tem permissão para fazer isso.",
  NOT_FOUND: "Não encontramos o que você procurava.",
  CONFLICT: "Esse registro mudou ou já existe. Atualize a página e tente de novo.",
  RATE_LIMITED: "Muitas tentativas seguidas. Aguarde um pouco e tente de novo.",
  PRECONDITION_FAILED: "Essa ação não pode ser feita agora.",
  UNAVAILABLE: "O serviço está indisponível no momento. Tente de novo em instantes.",
  INTERNAL: "Algo deu errado do nosso lado. Tente de novo em instantes.",
};

const HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION_FAILED: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  PRECONDITION_FAILED: 412,
  UNAVAILABLE: 503,
  INTERNAL: 500,
};

export interface AppErrorOptions {
  message?: string;
  fields?: FieldErrors;
  retryAfterSeconds?: number;
  cause?: unknown;
}

/** Thrown inside use cases; converted to a Result at the adapter boundary. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly fields: FieldErrors | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(code: ErrorCode, options: AppErrorOptions = {}) {
    super(options.message ?? DEFAULT_MESSAGES[code], { cause: options.cause });
    this.name = "AppError";
    this.code = code;
    this.fields = options.fields;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }

  get httpStatus(): number {
    return HTTP_STATUS[this.code];
  }
}

export function defaultMessage(code: ErrorCode): string {
  return DEFAULT_MESSAGES[code];
}

export function httpStatusFor(code: ErrorCode): number {
  return HTTP_STATUS[code];
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}
