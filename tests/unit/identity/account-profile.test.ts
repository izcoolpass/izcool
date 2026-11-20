import { describe, expect, it, vi } from "vitest";
import { PHONE_HELP, updateAccountProfile, type AccountProfileDeps } from "@/modules/identity/application/account-profile";

const actor = { accountId: "a-1", requestIp: "10.0.0.1" };

function deps(over: { allowed?: boolean; outcome?: "ok" | "not_found" } = {}) {
  const update = vi.fn(async (_id: string, _input: { fullName: string; phone: string | null }) => over.outcome ?? ("ok" as const));
  const read = vi.fn(async () => null);
  const hit = vi.fn(async (_checks: readonly { key: string; rule: { limit: number; windowSeconds: number } }[]) => ({ allowed: over.allowed ?? true, retryAfterSeconds: 90 }));
  const record = vi.fn(async () => undefined);
  const value: AccountProfileDeps = { store: { read, update }, limiter: { hit }, events: { record } };
  return { value, update, hit, record };
}

describe("updateAccountProfile", () => {
  it("saves the normalized name and the phone as E.164, for the caller's own account only", async () => {
    const d = deps();
    const result = await updateAccountProfile(d.value, actor, { fullName: "  Lúcia   Lojista ", phone: "(62) 99999-1234" });
    expect(result).toEqual({ success: true, data: { saved: true } });
    expect(d.update).toHaveBeenCalledWith("a-1", { fullName: "Lúcia Lojista", phone: "+5562999991234" });
  });

  it("accepts a blank phone and stores no phone", async () => {
    const d = deps();
    await updateAccountProfile(d.value, actor, { fullName: "Lúcia Lojista", phone: "   " });
    expect(d.update).toHaveBeenCalledWith("a-1", { fullName: "Lúcia Lojista", phone: null });
  });

  it("explains a phone that is not Brazilian, before spending the limit or writing", async () => {
    const d = deps();
    const result = await updateAccountProfile(d.value, actor, { fullName: "Lúcia", phone: "12345" });
    expect(result).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED", fields: { phone: [PHONE_HELP] } } });
    expect(d.hit).not.toHaveBeenCalled();
    expect(d.update).not.toHaveBeenCalled();
  });

  it.each([["", "empty"], ["A", "one letter"], ["x".repeat(121), "too long"], ["‮​", "only invisible characters"]])("refuses a name that is %s (%s)", async (fullName) => {
    const d = deps();
    expect(await updateAccountProfile(d.value, actor, { fullName, phone: "" })).toMatchObject({ success: false, error: { fields: { fullName: [expect.any(String)] } } });
    expect(d.update).not.toHaveBeenCalled();
  });

  it("strips invisible and control characters from the name", async () => {
    const d = deps();
    await updateAccountProfile(d.value, actor, { fullName: "Lú‮cia​ Lojista\n", phone: "" });
    expect(d.update).toHaveBeenCalledWith("a-1", { fullName: "Lúcia Lojista", phone: null });
  });

  it("is paced per account: refused and recorded, nothing written", async () => {
    const d = deps({ allowed: false });
    const result = await updateAccountProfile(d.value, actor, { fullName: "Lúcia Lojista", phone: "" });
    expect(result).toMatchObject({ success: false, error: { code: "RATE_LIMITED", retryAfterSeconds: 90 } });
    expect(d.update).not.toHaveBeenCalled();
    expect(d.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "rate_limit.account_profile", actorAccountId: "a-1", statusCode: 429 }));
    expect(d.hit.mock.calls[0]?.[0]).toEqual([expect.objectContaining({ key: "a-1", rule: expect.objectContaining({ limit: 20, windowSeconds: 900 }) })]);
  });

  it("is not found when the account row is gone", async () => {
    expect(await updateAccountProfile(deps({ outcome: "not_found" }).value, actor, { fullName: "Lúcia Lojista", phone: "" })).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
  });
});
