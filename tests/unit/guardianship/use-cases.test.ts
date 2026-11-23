import { describe, expect, it, vi } from "vitest";
import type { RateCheck } from "@/modules/security";
import { addGuardian, resendGuardianInvite, revokeGuardian } from "@/modules/guardianship/application/guardians";
import type { AddOutcome, GuardianshipDeps, GuardianshipStore } from "@/modules/guardianship/application/ports";
import type { KnownAccount } from "@/modules/guardianship/domain/guardianship";

const SCHOOL = "22222222-2222-4222-8222-222222222222";
const MEMBER = "44444444-4444-4444-8444-444444444444";
const LINK = "55555555-5555-4555-8555-555555555555";
const STAFF = { accountId: "11111111-1111-4111-8111-111111111111", requestIp: null, schoolId: SCHOOL };
const FORM = { memberId: MEMBER, fullName: "Ana Souza", email: "ana@exemplo.com", relationship: "mother" };

function setup(over: { account?: KnownAccount; add?: AddOutcome; exhausted?: boolean; demo?: boolean; ensure?: string | null } = {}) {
  const store = {
    accountByEmail: vi.fn(async () => over.account ?? null),
    add: vi.fn(async () => over.add ?? ({ kind: "created", status: "invited" } as AddOutcome)),
    revoke: vi.fn(async () => "ok" as const),
    resend: vi.fn(async () => "ok" as const),
  } satisfies GuardianshipStore;
  const deps: GuardianshipDeps = {
    store,
    authUsers: { ensureUser: vi.fn(async () => (over.ensure === undefined ? "99999999-9999-4999-8999-999999999999" : over.ensure)) },
    limiter: { hit: vi.fn(async (_: readonly RateCheck[]) => ({ allowed: !over.exhausted, retryAfterSeconds: 90 })) },
    events: { record: vi.fn(async () => undefined) },
    outbox: { deliverSoon: vi.fn() },
    demo: over.demo ?? false,
  };
  return { deps, store };
}

describe("addGuardian", () => {
  it("refuses anyone without a school (only coordination and secretaria of the active school act)", async () => {
    const { deps, store } = setup();
    const r = await addGuardian(deps, { ...STAFF, schoolId: null }, FORM);
    expect(r).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    expect(store.add).not.toHaveBeenCalled();
  });

  it("uses the school of the active profile, never one from the form", async () => {
    const { deps, store } = setup();
    await addGuardian(deps, STAFF, { ...FORM, schoolId: "00000000-0000-4000-8000-000000000000" });
    expect(store.add).toHaveBeenCalledWith(expect.objectContaining({ schoolId: SCHOOL }), expect.anything(), expect.anything(), expect.anything());
  });

  it("rate limits per account and per school before anything else", async () => {
    const { deps, store } = setup({ exhausted: true });
    const r = await addGuardian(deps, STAFF, FORM);
    expect(r).toMatchObject({ success: false, error: { code: "RATE_LIMITED", retryAfterSeconds: 90 } });
    expect(store.accountByEmail).not.toHaveBeenCalled();
    const checks = (deps.limiter.hit as ReturnType<typeof vi.fn>).mock.calls[0]![0] as RateCheck[];
    expect(checks.map((c) => c.key)).toEqual([STAFF.accountId, SCHOOL]);
  });

  it("an unknown e-mail creates the Auth user and an invited link, and kicks the outbox", async () => {
    const { deps, store } = setup();
    const r = await addGuardian(deps, STAFF, FORM);
    expect(r).toEqual({ success: true, data: { status: "invited" } });
    expect(deps.authUsers.ensureUser).toHaveBeenCalledWith("ana@exemplo.com", "Ana Souza");
    expect(store.add).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ email: "ana@exemplo.com" }), { kind: "invite_new" }, "99999999-9999-4999-8999-999999999999");
    expect(deps.outbox.deliverSoon).toHaveBeenCalledOnce();
  });

  it("a live account is linked at once and no Auth user is created", async () => {
    const { deps, store } = setup({ account: { accountId: "a1", status: "active" }, add: { kind: "created", status: "active" } });
    const r = await addGuardian(deps, STAFF, FORM);
    expect(r).toEqual({ success: true, data: { status: "active" } });
    expect(deps.authUsers.ensureUser).not.toHaveBeenCalled();
    expect(store.add).toHaveBeenCalledWith(expect.anything(), expect.anything(), { kind: "activate", accountId: "a1" }, null);
  });

  it("a suspended account is refused without saying why", async () => {
    const { deps, store } = setup({ account: { accountId: "a1", status: "suspended" } });
    const r = await addGuardian(deps, STAFF, FORM);
    expect(r).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
    expect(store.add).not.toHaveBeenCalled();
  });

  it.each([
    [{ kind: "member_not_found" }, "NOT_FOUND"],
    [{ kind: "adult" }, "PRECONDITION_FAILED"],
    [{ kind: "limit" }, "PRECONDITION_FAILED"],
    [{ kind: "duplicate" }, "CONFLICT"],
    [{ kind: "own_account" }, "VALIDATION_FAILED"],
  ] as const)("maps the store outcome %j to %s and does not kick the outbox", async (add, code) => {
    const { deps } = setup({ add });
    const r = await addGuardian(deps, STAFF, FORM);
    expect(r).toMatchObject({ success: false, error: { code } });
    expect(deps.outbox.deliverSoon).not.toHaveBeenCalled();
  });

  it("reports an Auth failure as unavailable and writes nothing", async () => {
    const { deps, store } = setup({ ensure: null });
    expect(await addGuardian(deps, STAFF, FORM)).toMatchObject({ success: false, error: { code: "UNAVAILABLE" } });
    expect(store.add).not.toHaveBeenCalled();
  });

  it("validates the form (bad e-mail, no relationship) before touching the store", async () => {
    const { deps, store } = setup();
    const r = await addGuardian(deps, STAFF, { ...FORM, email: "x", relationship: "" });
    expect(r).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED", fields: { email: expect.any(Array), relationship: expect.any(Array) } } });
    expect(store.accountByEmail).not.toHaveBeenCalled();
  });

  it("the demo accepts only fictitious e-mails", async () => {
    const { deps } = setup({ demo: true });
    expect(await addGuardian(deps, STAFF, FORM)).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
    expect(await addGuardian(deps, STAFF, { ...FORM, email: "pai@demo.izcool.com.br" })).toMatchObject({ success: true });
  });
});

describe("revokeGuardian", () => {
  it("needs a school, a reason and a link id; the store scopes the link to the school", async () => {
    const { deps, store } = setup();
    expect(await revokeGuardian(deps, { ...STAFF, schoolId: null }, { guardianshipId: LINK, reason: "Pedido da família" })).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    expect(await revokeGuardian(deps, STAFF, { guardianshipId: LINK, reason: "" })).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
    expect(await revokeGuardian(deps, STAFF, { guardianshipId: LINK, reason: "Pedido da família" })).toEqual({ success: true, data: { revoked: true } });
    expect(store.revoke).toHaveBeenCalledWith(expect.objectContaining({ schoolId: SCHOOL }), LINK, "Pedido da família");
  });

  it("a link of another school looks like a missing one", async () => {
    const { deps, store } = setup();
    store.revoke.mockResolvedValueOnce("not_found" as never);
    expect(await revokeGuardian(deps, STAFF, { guardianshipId: LINK, reason: "Pedido da família" })).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
  });
});

describe("resendGuardianInvite", () => {
  it("queues a new invite and kicks the outbox; an already active link is refused", async () => {
    const { deps, store } = setup();
    expect(await resendGuardianInvite(deps, STAFF, { guardianshipId: LINK })).toEqual({ success: true, data: { queued: true } });
    expect(deps.outbox.deliverSoon).toHaveBeenCalledOnce();
    store.resend.mockResolvedValueOnce("not_invited" as never);
    expect(await resendGuardianInvite(deps, STAFF, { guardianshipId: LINK })).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED" } });
  });
});
