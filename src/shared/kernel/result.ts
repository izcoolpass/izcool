import type { z } from "zod";
import { type AppError, defaultMessage, type ErrorCode, type FieldErrors } from "./errors";

/** The response contract of every Server Action and Route Handler (docs/other-skills.md). */
export interface ErrorBody {
  code: ErrorCode;
  message: string;
  fields?: FieldErrors;
  retryAfterSeconds?: number;
}

export type Result<T> = { success: true; data: T } | { success: false; error: ErrorBody };

export function ok<T>(data: T): Result<T> {
  return { success: true, data };
}

export function fail(code: ErrorCode, options: Omit<ErrorBody, "code" | "message"> & { message?: string } = {}): Result<never> {
  const error: ErrorBody = { code, message: options.message ?? defaultMessage(code) };
  if (options.fields) error.fields = options.fields;
  if (options.retryAfterSeconds !== undefined) error.retryAfterSeconds = options.retryAfterSeconds;
  return { success: false, error };
}

export function failFromAppError(error: AppError): Result<never> {
  return fail(error.code, {
    message: error.message,
    ...(error.fields ? { fields: error.fields } : {}),
    ...(error.retryAfterSeconds !== undefined ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
  });
}

/** Maps zod issues to `{ field: [messages] }`; nested paths are joined with dots. */
export function fieldErrorsFromZod(error: z.ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_form";
    (fields[key] ??= []).push(issue.message);
  }
  return fields;
}

export function failFromZod(error: z.ZodError): Result<never> {
  return fail("VALIDATION_FAILED", { fields: fieldErrorsFromZod(error) });
}
