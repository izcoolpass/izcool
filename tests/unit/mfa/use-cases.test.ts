import { describe, expect, it, vi } from "vitest";
import { verifyChallenge } from "@/modules/mfa/application/challenge";
import { confirmEnrollment, regenerateRecoveryCodes, startEnrollment } from "@/modules/mfa/application/enroll";
import type { MfaDeps } from "@/modules/mfa/application/ports";
import { recoverAccess } from "@/modules/mfa/application/recovery";
import { readMfaStatus } from "@/modules/mfa/application/status";
import { RATE_LIMITS } from "@/modules/security/application/limits";
import type { RateVerdict } from "@/modules/security/application/ports";

const ACCOUNT = "33333333-3333-4333-8333-333333333333";
const FACTOR = "55555555-5555-4555-8555-555555555555";
const SESSION = "44444444-4444-4444-8444-444444444444";
const actor = { accountId: ACCOUNT };
const request = { ip: "203.0.113.7", userAgent: "vitest" };
const verifiedFactor = { id: FACTOR, createdAt: "2026-11-22T12:00:00Z" };
const unfinished = { verified: [], unverified: [{ id: FACTOR, createdAt: "2026-11-22T12:00:00Z" }] };

type Overrides = { [K in keyof MfaDeps]?: Partial<MfaDeps[K]> } & { digest?: MfaDeps["digest"] };

/** Deterministic pseudo-random bytes (xorshift32): every call differs, so ten distinct codes can be drawn. */
function stream() {
  let x = 2463534242;
  return (size: number) =>
    Uint8Array.from({ length: size }, () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) & 255;
    });
}

/** Every port is a spy; `calls` records the order of the side effects that matter. */
function fakeDeps(overrides: Overrides = {}) {
  const calls: string[] = [];
  const track = <T,>(name: string, value: T) => vi.fn(async () => {
    calls.push(name);
    return value;
  });
  const deps: MfaDeps = {
    session: {
      factors: vi.fn(async () => ({ verified: [verifiedFactor], unverified: [] })),
      removeUnverified: vi.fn(async () => true),
      enroll: vi.fn(async () => ({ factorId: FACTOR, qrSrc: "data:image/svg+xml;charset=utf-8,x", secret: "SECRET" })),
      verify: vi.fn(async () => "ok" as const),
      ...overrides.session,
    },
    adminAuth: { deleteAllFactors: track("deleteFactors", true), ...overrides.adminAuth },
    store: {
      codeSummary: vi.fn(async () => ({ unused: 7, generatedAt: "2026-11-22 10:15:00+00" })),
      enable: track("enable", undefined),
      regenerate: track("regenerate", undefined),
      consumeRecoveryCode: track("consume", true),
      revokeRecoveryCodes: track("revoke", undefined),
      ...overrides.store,
    },
    limiter: {
      hit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 }) as RateVerdict),
      peek: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 }) as RateVerdict),
      ...overrides.limiter,
    },
    events: { record: vi.fn(async () => undefined), ...overrides.events },
    digest: overrides.digest ?? ((code) => `digest:${code}`),
    randomBytes: stream(),
  };
  return { deps, calls };
}

const fieldsOf = (result: { success: boolean; error?: { fields?: Record<string, string[]> } }) => (result.success ? null : result.error?.fields);
const codeOf = (result: { success: boolean; error?: { code: string } }) => (result.success ? null : result.error?.code);

describe("verifyChallenge (login step 2)", () => {
  it("verifies on the account's verified factor and spends one attempt that fails closed", async () => {
    const { deps } = fakeDeps();
    expect(await verifyChallenge(deps, actor, { code: "123 456" }, request)).toEqual({ success: true, data: true });
    expect(deps.session.verify).toHaveBeenCalledWith(FACTOR, "123456");
    expect(deps.limiter.hit).toHaveBeenCalledWith([{ rule: RATE_LIMITS.mfaVerifyAccount, key: ACCOUNT }], { failClosed: true });
  });

  it("a wrong code answers 'Código inválido.' and records a warning event", async () => {
    const { deps } = fakeDeps({ session: { verify: async () => "invalid" } });
    const result = await verifyChallenge(deps, actor, { code: "000000" }, request);
    expect(fieldsOf(result)).toEqual({ code: ["Código inválido."] });
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.mfa_failed", severity: "warning", actorAccountId: ACCOUNT }));
  });

  it("a malformed code is refused without spending an attempt or asking Auth", async () => {
    const { deps } = fakeDeps();
    const result = await verifyChallenge(deps, actor, { code: "12ab" }, request);
    expect(fieldsOf(result)).toEqual({ code: ["Código inválido."] });
    expect(deps.limiter.hit).not.toHaveBeenCalled();
    expect(deps.session.verify).not.toHaveBeenCalled();
  });

  it("past the budget it locks: critical event, wait time, and Auth is never asked", async () => {
    const { deps } = fakeDeps({ limiter: { hit: async () => ({ allowed: false, retryAfterSeconds: 600 }) } });
    const result = await verifyChallenge(deps, actor, { code: "123456" }, request);
    expect(result.success ? null : result.error).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 600 });
    expect(result.success ? "" : result.error.message).toContain("10 minutos");
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.mfa_locked", severity: "critical" }));
    expect(deps.session.factors).not.toHaveBeenCalled();
    expect(deps.session.verify).not.toHaveBeenCalled();
  });

  it("without a verified factor it asks for enrollment instead of verifying", async () => {
    const { deps } = fakeDeps({ session: { factors: async () => ({ verified: [], unverified: [] }) } });
    expect(codeOf(await verifyChallenge(deps, actor, { code: "123456" }, request))).toBe("PRECONDITION_FAILED");
    expect(deps.session.verify).not.toHaveBeenCalled();
  });

  it("an Auth outage is UNAVAILABLE, not a wrong code (no failed-attempt event)", async () => {
    const { deps } = fakeDeps({ session: { verify: async () => "failed" } });
    expect(codeOf(await verifyChallenge(deps, actor, { code: "123456" }, request))).toBe("UNAVAILABLE");
    expect(deps.events.record).not.toHaveBeenCalled();
  });
});

describe("daily wrong-code budget and limiter outages", () => {
  it("a wrong code also spends the daily miss bucket (fails closed)", async () => {
    const { deps } = fakeDeps({ session: { verify: async () => "invalid" } });
    await verifyChallenge(deps, actor, { code: "000000" }, request);
    expect(deps.limiter.hit).toHaveBeenCalledWith([{ rule: RATE_LIMITS.mfaMissAccount, key: ACCOUNT }], { failClosed: true });
  });

  it("the miss that exhausts the day is a critical lock with reason daily_misses", async () => {
    const hit = vi.fn(async (checks: readonly { rule: { bucket: string } }[]) =>
      checks[0]!.rule.bucket === RATE_LIMITS.mfaMissAccount.bucket ? { allowed: false, retryAfterSeconds: 3600 } : { allowed: true, retryAfterSeconds: 0 });
    const { deps } = fakeDeps({ session: { verify: async () => "invalid" }, limiter: { hit } });
    await verifyChallenge(deps, actor, { code: "000000" }, request);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.mfa_locked", severity: "critical", metadata: { reason: "daily_misses" } }));
  });

  it("once the day's wrong codes are spent, even a right code is refused and Auth is never asked", async () => {
    const { deps } = fakeDeps({ limiter: { peek: async () => ({ allowed: false, retryAfterSeconds: 7200 }) } });
    const result = await verifyChallenge(deps, actor, { code: "123456" }, request);
    expect(result.success ? null : result.error).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 7200 });
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.mfa_locked", severity: "critical", metadata: { reason: "daily_misses" } }));
    expect(deps.session.verify).not.toHaveBeenCalled();
    expect(deps.limiter.hit).not.toHaveBeenCalled();
  });

  it("a limiter outage refuses but is only a warning tagged limiter_unavailable", async () => {
    const { deps } = fakeDeps({ limiter: { hit: async () => ({ allowed: false, retryAfterSeconds: 60, unavailable: true }) } });
    expect(codeOf(await verifyChallenge(deps, actor, { code: "123456" }, request))).toBe("RATE_LIMITED");
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.mfa_locked", severity: "warning", metadata: { reason: "limiter_unavailable" } }));
  });

  it("tries every verified factor before calling the code wrong", async () => {
    const second = { id: "77777777-7777-4777-8777-777777777777", createdAt: "x" };
    const verify = vi.fn(async (id: string) => (id === second.id ? ("ok" as const) : ("invalid" as const)));
    const { deps } = fakeDeps({ session: { factors: async () => ({ verified: [verifiedFactor, second], unverified: [] }), verify } });
    expect(await verifyChallenge(deps, actor, { code: "123456" }, request)).toEqual({ success: true, data: true });
    expect(verify).toHaveBeenCalledTimes(2);
    expect(deps.events.record).not.toHaveBeenCalled();
  });
});

describe("startEnrollment / confirmEnrollment (first access)", () => {
  it("removes abandoned factors, then enrolls a new one", async () => {
    const { deps } = fakeDeps({ session: { factors: async () => ({ verified: [], unverified: [{ id: "old", createdAt: "x" }] }) } });
    const result = await startEnrollment(deps, actor);
    expect(result).toMatchObject({ success: true, data: { factorId: FACTOR, secret: "SECRET" } });
    expect(deps.session.removeUnverified).toHaveBeenCalledWith("old");
  });

  it("is refused when a factor is already active", async () => {
    const { deps } = fakeDeps();
    expect(codeOf(await startEnrollment(deps, actor))).toBe("PRECONDITION_FAILED");
    expect(deps.session.enroll).not.toHaveBeenCalled();
  });

  it("the first valid code stores ONLY digests of ten codes and records the event", async () => {
    const { deps } = fakeDeps({ session: { factors: async () => unfinished } });
    const result = await confirmEnrollment(deps, actor, { factorId: FACTOR, code: "654321" }, request);
    expect(result.success).toBe(true);
    const shown = result.success ? result.data.recoveryCodes : [];
    expect(shown).toHaveLength(10);
    const stored = vi.mocked(deps.store.enable).mock.calls[0] as unknown as [string, string[], string | null];
    expect(stored[0]).toBe(ACCOUNT);
    expect(stored[1]).toEqual(shown.map((code) => `digest:${code}`));
    expect(stored[1].some((digest) => shown.includes(digest))).toBe(false);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "account.mfa_enabled", severity: "critical" }));
  });

  it("refuses to confirm over an active factor, or a factor that is not this admin's unfinished one", async () => {
    const active = fakeDeps();
    expect(codeOf(await confirmEnrollment(active.deps, actor, { factorId: FACTOR, code: "654321" }, request))).toBe("PRECONDITION_FAILED");
    expect(active.deps.session.verify).not.toHaveBeenCalled();
    const stranger = fakeDeps({ session: { factors: async () => unfinished } });
    const other = "66666666-6666-4666-8666-666666666666";
    expect(codeOf(await confirmEnrollment(stranger.deps, actor, { factorId: other, code: "654321" }, request))).toBe("PRECONDITION_FAILED");
    expect(stranger.deps.session.verify).not.toHaveBeenCalled();
    expect(stranger.calls).not.toContain("enable");
  });

  it("a wrong first code stores nothing", async () => {
    const { deps, calls } = fakeDeps({ session: { factors: async () => unfinished, verify: async () => "invalid" } });
    const result = await confirmEnrollment(deps, actor, { factorId: FACTOR, code: "000000" }, request);
    expect(fieldsOf(result)).toEqual({ code: ["Código inválido."] });
    expect(calls).not.toContain("enable");
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.mfa_failed" }));
  });

  it("rejects a factor id that is not a uuid before anything else", async () => {
    const { deps } = fakeDeps();
    expect(codeOf(await confirmEnrollment(deps, actor, { factorId: "nope", code: "654321" }, request))).toBe("VALIDATION_FAILED");
    expect(deps.limiter.hit).not.toHaveBeenCalled();
  });
});

describe("regenerateRecoveryCodes", () => {
  it("needs a valid current code, then replaces the codes and records the event", async () => {
    const { deps, calls } = fakeDeps();
    const result = await regenerateRecoveryCodes(deps, actor, { code: "123456" }, request);
    expect(result.success && result.data.recoveryCodes).toHaveLength(10);
    expect(calls).toEqual(["regenerate"]);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "account.mfa_codes_regenerated" }));
  });

  it("a wrong code leaves the old codes alone", async () => {
    const { deps, calls } = fakeDeps({ session: { verify: async () => "invalid" } });
    expect(fieldsOf(await regenerateRecoveryCodes(deps, actor, { code: "000000" }, request))).toEqual({ code: ["Código inválido."] });
    expect(calls).toEqual([]);
  });
});

describe("recoverAccess (lost phone)", () => {
  it("spends the code, THEN removes the factors, THEN revokes the rest, then records a warning event", async () => {
    const { deps, calls } = fakeDeps();
    const result = await recoverAccess(deps, { ...actor, sessionId: SESSION }, { code: "abcd 2345" }, request);
    expect(result).toEqual({ success: true, data: { redirectTo: "/admin/verificacao/ativar" } });
    expect(calls).toEqual(["consume", "deleteFactors", "revoke"]);
    expect(deps.store.consumeRecoveryCode).toHaveBeenCalledWith(ACCOUNT, "digest:ABCD-2345");
    expect(deps.adminAuth.deleteAllFactors).toHaveBeenCalledWith(ACCOUNT);
    expect(deps.store.revokeRecoveryCodes).toHaveBeenCalledWith(ACCOUNT, request.ip, SESSION);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "account.mfa_recovered", severity: "critical" }));
  });

  it("an unknown or used code changes nothing and records a failed attempt", async () => {
    const { deps, calls } = fakeDeps({ store: { consumeRecoveryCode: async () => false } });
    const result = await recoverAccess(deps, actor, { code: "ABCD-2345" }, request);
    expect(fieldsOf(result)).toEqual({ code: ["Código de recuperação inválido ou já usado."] });
    expect(calls).toEqual([]);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.mfa_failed", metadata: { via: "recovery" } }));
  });

  it("a malformed code is refused without spending an attempt", async () => {
    const { deps } = fakeDeps();
    expect(fieldsOf(await recoverAccess(deps, actor, { code: "1234" }, request))).toBeTruthy();
    expect(deps.limiter.hit).not.toHaveBeenCalled();
    expect(deps.store.consumeRecoveryCode).not.toHaveBeenCalled();
  });

  it("shares the locked budget: critical event, nothing spent", async () => {
    const { deps, calls } = fakeDeps({ limiter: { hit: async () => ({ allowed: false, retryAfterSeconds: 120 }) } });
    expect(codeOf(await recoverAccess(deps, actor, { code: "ABCD-2345" }, request))).toBe("RATE_LIMITED");
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.mfa_locked", severity: "critical" }));
    expect(calls).toEqual([]);
  });

  it("when Auth refuses to remove the factors, the codes are NOT revoked and no recovery is recorded", async () => {
    const { deps, calls } = fakeDeps({ adminAuth: { deleteAllFactors: async () => false } });
    expect(codeOf(await recoverAccess(deps, actor, { code: "ABCD-2345" }, request))).toBe("UNAVAILABLE");
    expect(calls).toEqual(["consume"]);
    expect(deps.events.record).not.toHaveBeenCalled();
  });
});

describe("readMfaStatus", () => {
  it("reports the factor's date and the unused codes", async () => {
    const { deps } = fakeDeps();
    expect(await readMfaStatus(deps, actor)).toEqual({ enabled: true, enabledSince: new Date("2026-11-22T12:00:00Z"), unusedCodes: 7, codesGeneratedAt: new Date("2026-11-22T10:15:00Z") });
  });

  it("claims nothing when Auth cannot be reached", async () => {
    const { deps } = fakeDeps({ session: { factors: async () => null } });
    expect(await readMfaStatus(deps, actor)).toMatchObject({ enabled: false, enabledSince: null });
  });
});
