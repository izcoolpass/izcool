import "server-only";
import { sql } from "drizzle-orm";
import { digest } from "@/shared/infrastructure/crypto/pii";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { serverEnv } from "@/shared/infrastructure/env";
import { log } from "@/shared/infrastructure/logger";
import type { RateCheck, RateLimiter, RateOptions, RatePeeker, RateVerdict } from "../application/ports";

/**
 * Sliding-window limiter on Postgres (`app.rate_limit_hit` counts, `app.rate_limit_peek` only reads).
 * Keys are HMAC digests, never raw emails/CPFs/IPs. Availability controls fail OPEN on a DB error,
 * with an error log (plan §3); disclosure controls pass `failClosed` and are refused instead.
 * The Upstash adapter (backlog) implements the same port.
 */
async function evaluate(fn: "app.rate_limit_hit" | "app.rate_limit_peek", checks: readonly RateCheck[], options?: RateOptions): Promise<RateVerdict> {
  if (checks.length === 0) return { allowed: true, retryAfterSeconds: 0 };
  const hmacKey = serverEnv().PII_HMAC_KEY;
  const call = sql.raw(fn); // one of the two literals above, never input
  try {
    return await withSystemTransaction({ actorAccountId: null, purpose: "rate limit" }, async (tx) => {
      let verdict: RateVerdict = { allowed: true, retryAfterSeconds: 0 };
      for (const check of checks) {
        const keyDigest = digest(`${check.rule.bucket}\u0000${check.key.trim().toLowerCase()}`, hmacKey, "rate_limit");
        const rows = await tx.execute<{ allowed: boolean; retry_after_seconds: number }>(
          sql`select allowed, retry_after_seconds from ${call}(${check.rule.bucket}, ${keyDigest}, ${check.rule.limit}, ${check.rule.windowSeconds})`,
        );
        const row = rows[0];
        if (row && !row.allowed) {
          verdict = { allowed: false, retryAfterSeconds: Math.max(verdict.retryAfterSeconds, row.retry_after_seconds) };
        }
      }
      return verdict;
    });
  } catch (error) {
    const failClosed = options?.failClosed === true;
    log.error(`rate limiter unavailable; failing ${failClosed ? "closed" : "open"}`, { buckets: checks.map((c) => c.rule.bucket) }, error);
    return failClosed ? { allowed: false, retryAfterSeconds: 60, unavailable: true } : { allowed: true, retryAfterSeconds: 0 };
  }
}

export const dbRateLimiter: RateLimiter & RatePeeker = {
  hit: (checks, options) => evaluate("app.rate_limit_hit", checks, options),
  peek: (checks, options) => evaluate("app.rate_limit_peek", checks, options),
};
