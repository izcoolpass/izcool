import { describe, expect, it, vi } from "vitest";
import { accountIpKey, normaliseIp } from "@/modules/identity/application/deps";
import { RATE_LIMITS } from "@/modules/security/application/limits";
import { accountDetail, searchAccounts } from "@/modules/support/application/read";
import { unlockAttempts } from "@/modules/support/application/unlock";
import { classifyAccountQuery, escapeLike } from "@/modules/support/domain/support";
import { ADMIN, makeDeps, NOT_SUPER, REASON, TARGET, TARGET_ID } from "./harness";

const PARTNER = "33333333-3333-4333-8333-333333333333";

describe("classifyAccountQuery", () => {
  it("an @ is an e-mail, lowercased", () => {
    expect(classifyAccountQuery(" Maria@Gmail.com ")).toEqual({ kind: "email", value: "maria@gmail.com" });
  });
  it("eleven digits, masked or not, are a CPF", () => {
    expect(classifyAccountQuery("123.456.789-09")).toEqual({ kind: "cpf", digits: "12345678909" });
    expect(classifyAccountQuery("12345678909")).toEqual({ kind: "cpf", digits: "12345678909" });
  });
  it("a member code is normalized", () => {
    expect(classifyAccountQuery("knn 7f4k2")).toEqual({ kind: "code", code: "KNN-7F4K2" });
  });
  it("a name stays a name, and one letter is too short", () => {
    expect(classifyAccountQuery("Ana Silva")).toEqual({ kind: "name", value: "Ana Silva" });
    expect(classifyAccountQuery("a")).toBeNull();
    expect(classifyAccountQuery("   ")).toBeNull();
  });
  it("escapes LIKE wildcards", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });
});

describe("searchAccounts", () => {
  it("is forbidden for a non super admin", async () => {
    expect(await searchAccounts(makeDeps(), NOT_SUPER, "maria")).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
  });
  it("digests a CPF before it reaches the store and never passes the digits", async () => {
    const deps = makeDeps();
    await searchAccounts(deps, ADMIN, "123.456.789-09");
    expect(deps.store.search).toHaveBeenCalledWith({ kind: "cpf", digest: "cpf:12345678909" });
    expect(JSON.stringify(vi.mocked(deps.store.search).mock.calls)).not.toContain("digits");
  });
  it("returns null results for an empty box without querying", async () => {
    const deps = makeDeps();
    expect(await searchAccounts(deps, ADMIN, "")).toEqual({ success: true, data: { results: null, kind: null, echo: "" } });
    expect(deps.store.search).not.toHaveBeenCalled();
  });
  it("never sends a CPF back: the echo is empty and the kind says CPF", async () => {
    const deps = makeDeps();
    for (const typed of ["123.456.789-09", "12345678909", "123.456.789-0"]) {
      expect(await searchAccounts(deps, ADMIN, typed)).toMatchObject({ success: true, data: { echo: "" } });
    }
    expect(await searchAccounts(deps, ADMIN, "12345678909")).toMatchObject({ data: { kind: "cpf", echo: "" } });
  });
  it("echoes e-mail, name and code searches so the box keeps what was typed", async () => {
    const deps = makeDeps();
    expect(await searchAccounts(deps, ADMIN, " Maria@Gmail.com ")).toMatchObject({ data: { kind: "email", echo: "Maria@Gmail.com" } });
    expect(await searchAccounts(deps, ADMIN, "Ana Silva")).toMatchObject({ data: { kind: "name", echo: "Ana Silva" } });
    expect(await searchAccounts(deps, ADMIN, "knn 7f4k2")).toMatchObject({ data: { kind: "code", echo: "knn 7f4k2" } });
  });
});

describe("accountDetail", () => {
  it("answers NOT_FOUND for a bad id or a missing account, FORBIDDEN for others", async () => {
    const deps = makeDeps();
    expect(await accountDetail(deps, ADMIN, "nope")).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
    expect(await accountDetail(deps, ADMIN, TARGET_ID)).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
    expect(await accountDetail(deps, NOT_SUPER, TARGET_ID)).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
  });
});

describe("unlockAttempts", () => {
  it("clears the account buckets (canonical key, known IPs, counter) and reports", async () => {
    const deps = makeDeps({ store: { recentLoginIps: async () => ["198.51.100.7"], partnerIdsOf: async () => [PARTNER] } });
    const result = await unlockAttempts(deps, ADMIN, { accountId: TARGET_ID, reason: REASON });
    expect(result).toEqual({ success: true, data: { limitRows: 3, attendantsReset: 0 } });
    const [id, plan, reason] = vi.mocked(deps.store.unlockAttempts).mock.calls[0]!;
    expect(id).toBe(TARGET_ID);
    expect(reason).toBe(REASON);
    expect(plan.keys).toEqual(
      expect.arrayContaining([
        { bucket: RATE_LIMITS.loginAccount.bucket, key: "maria@gmail.com" },
        { bucket: RATE_LIMITS.loginAccountIp.bucket, key: "maria@gmail.com|sem-ip" },
        { bucket: RATE_LIMITS.loginAccountIp.bucket, key: "maria@gmail.com|198.51.100.7" },
        { bucket: RATE_LIMITS.recoveryAccount.bucket, key: "maria@gmail.com" },
        { bucket: RATE_LIMITS.counterPinAccount.bucket, key: TARGET_ID },
        { bucket: RATE_LIMITS.counterPinPartner.bucket, key: PARTNER },
      ]),
    );
    expect(plan.partnerIds).toEqual([PARTNER]);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "support.unlock_attempts" }));
  });

  it("normalises the IPs: an IPv4-mapped address and its plain form share one key", async () => {
    const deps = makeDeps({ store: { recentLoginIps: async () => ["::ffff:198.51.100.7", "198.51.100.7", "2001:DB8::1"] } });
    await unlockAttempts(deps, ADMIN, { accountId: TARGET_ID, reason: REASON });
    const keys = vi.mocked(deps.store.unlockAttempts).mock.calls[0]![1].keys.filter((k) => k.bucket === RATE_LIMITS.loginAccountIp.bucket).map((k) => k.key);
    expect(keys).toEqual(["maria@gmail.com|sem-ip", "maria@gmail.com|198.51.100.7", "maria@gmail.com|2001:db8::1"]);
  });

  it("uses the canonical e-mail so every Gmail variant shares one budget", async () => {
    const deps = makeDeps({ store: { target: async () => ({ ...TARGET, email: "Ma.ria+x@googlemail.com" }) } });
    await unlockAttempts(deps, ADMIN, { accountId: TARGET_ID, reason: REASON });
    expect(vi.mocked(deps.store.unlockAttempts).mock.calls[0]![1].keys).toContainEqual({ bucket: RATE_LIMITS.loginAccount.bucket, key: "maria@gmail.com" });
  });

  it("is forbidden for a non super admin and needs a reason", async () => {
    expect(await unlockAttempts(makeDeps(), NOT_SUPER, { accountId: TARGET_ID, reason: REASON })).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    expect(await unlockAttempts(makeDeps(), ADMIN, { accountId: TARGET_ID, reason: "curto" })).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
  });
});

describe("IP normalisation (login limiter key and unlock share it)", () => {
  it("strips the IPv4-mapped prefix, lowercases and trims", () => {
    expect(normaliseIp("::ffff:198.51.100.7")).toBe("198.51.100.7");
    expect(normaliseIp(" ::FFFF:198.51.100.7 ")).toBe("198.51.100.7");
    expect(normaliseIp("2001:DB8::1")).toBe("2001:db8::1");
    expect(normaliseIp("198.51.100.7")).toBe("198.51.100.7");
    expect(normaliseIp("::ffff:abcd:1234")).toBe("::ffff:abcd:1234");
  });
  it("accountIpKey gives the same key for both spellings and degrades without an IP", () => {
    expect(accountIpKey("a@b.co", "::ffff:198.51.100.7")).toBe(accountIpKey("a@b.co", "198.51.100.7"));
    expect(accountIpKey("a@b.co", null)).toBe("a@b.co|sem-ip");
  });
});
