import * as Sentry from "@sentry/nextjs";

/**
 * `log.error` forwards here. `message` and `meta` arrive already scrubbed by the logger; the event
 * is scrubbed again in `beforeSend`. A no-op when Sentry has no client (no DSN).
 */
export function captureLoggedError(message: string, meta: Record<string, unknown> | undefined, error: unknown): void {
  try {
    if (!Sentry.getClient()) return;
    Sentry.captureException(error instanceof Error ? error : new Error(message), { extra: { message, ...(meta ? { meta } : {}) } });
  } catch {
    // Observability must never break the code path that is reporting an error.
  }
}
