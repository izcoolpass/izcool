import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** The Postgres limiter adapter: `hit` counts through app.rate_limit_hit, `peek` only reads through app.rate_limit_peek. */
const dialect = new PgDialect();
const calls: Array<{ text: string; params: unknown[] }> = [];
let row: { allowed: boolean; retry_after_seconds: number } = { allowed: true, retry_after_seconds: 0 };
let broken = false;

vi.mock("@/shared/infrastructure/env", () => ({ serverEnv: () => ({ PII_HMAC_KEY: Buffer.alloc(32, 3).toString("base64") }) }));
vi.mock("@/shared/infrastructure/logger", () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock("@/shared/infrastructure/db/privileged", () => ({
  withSystemTransaction: async (_context: unknown, work: (tx: unknown) => Promise<unknown>) => {
    if (broken) throw new Error("database down");
    return work({
      execute: async (query: SQL) => {
        const q = dialect.sqlToQuery(query);
        calls.push({ text: q.sql, params: q.params });
        return [row];
      },
    });
  },
}));

const { dbRateLimiter } = await import("@/modules/security/infrastructure/privileged-rate-limiter");

const rule = { bucket: "counter_pin.partner", limit: 10, windowSeconds: 900 };
const checks = [{ rule, key: "Store-1" }];

beforeEach(() => {
  calls.length = 0;
  row = { allowed: true, retry_after_seconds: 0 };
  broken = false;
});

describe("dbRateLimiter", () => {
  it("hit counts through app.rate_limit_hit and peek only reads through app.rate_limit_peek", async () => {
    await dbRateLimiter.hit(checks);
    await dbRateLimiter.peek(checks);
    expect(calls.map((c) => /app\.rate_limit_(hit|peek)/.exec(c.text)?.[0])).toEqual(["app.rate_limit_hit", "app.rate_limit_peek"]);
    // Both receive the same HMAC key digest (never the raw key), bucket, limit and window.
    expect(calls[0]!.params).toEqual(calls[1]!.params);
    expect(calls[0]!.params[0]).toBe(rule.bucket);
    expect(String(calls[0]!.params[1])).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(calls[0]!.params)).not.toContain("Store-1");
  });

  it("peek returns the strictest verdict and the longest wait", async () => {
    row = { allowed: false, retry_after_seconds: 90 };
    expect(await dbRateLimiter.peek([...checks, { rule: { ...rule, bucket: "counter_pin.account" }, key: "acc" }])).toEqual({ allowed: false, retryAfterSeconds: 90 });
    expect(calls).toHaveLength(2);
  });

  it("peek honours failClosed like hit, and fails open by default", async () => {
    broken = true;
    expect(await dbRateLimiter.peek(checks, { failClosed: true })).toEqual({ allowed: false, retryAfterSeconds: 60, unavailable: true });
    expect(await dbRateLimiter.peek(checks)).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });

  it("no checks means nothing to ask", async () => {
    expect(await dbRateLimiter.peek([])).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(calls).toHaveLength(0);
  });
});
