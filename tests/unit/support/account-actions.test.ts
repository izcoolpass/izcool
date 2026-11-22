import { describe, expect, it } from "vitest";
import { RATE_LIMITS } from "@/modules/security/application/limits";
import { resendInvite, sendPasswordReset, setAccountStatus, signOutEverywhere } from "@/modules/support/application/account-actions";
import { ADMIN, ADMIN_ID, makeDeps, NOT_SUPER, REASON, TARGET, TARGET_ID } from "./harness";

const base = { accountId: TARGET_ID, reason: REASON };
const withPassword = { ...base, adminPassword: "senha-do-admin" };

describe("support action gate (shared by every action)", () => {
  it("refuses anyone who is not a super admin, before touching any port", async () => {
    const deps = makeDeps();
    const result = await signOutEverywhere(deps, NOT_SUPER, base);
    expect(result).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    expect(deps.limiter.hit).not.toHaveBeenCalled();
    expect(deps.store.target).not.toHaveBeenCalled();
  });

  it.each([["short", "curto"], ["empty", ""], ["too long", "x".repeat(501)]])("rejects a %s reason", async (_name, reason) => {
    const deps = makeDeps();
    const result = await signOutEverywhere(deps, ADMIN, { ...base, reason });
    expect(result).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED", fields: { reason: expect.any(Array) } } });
    expect(deps.store.signOutEverywhere).not.toHaveBeenCalled();
  });

  it("rejects an account id that is not a uuid", async () => {
    const result = await signOutEverywhere(makeDeps(), ADMIN, { ...base, accountId: "x" });
    expect(result).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
  });

  it("is rate limited per admin: 30 an hour keyed by the admin account", async () => {
    const deps = makeDeps({ limiterAllowed: false });
    const result = await signOutEverywhere(deps, ADMIN, base);
    expect(result).toMatchObject({ success: false, error: { code: "RATE_LIMITED", retryAfterSeconds: 600 } });
    expect(deps.limiter.hit).toHaveBeenCalledWith([{ rule: RATE_LIMITS.supportActionAdmin, key: ADMIN_ID }]);
    expect(RATE_LIMITS.supportActionAdmin).toMatchObject({ limit: 30, windowSeconds: 3600 });
    expect(deps.store.signOutEverywhere).not.toHaveBeenCalled();
  });

  it("answers NOT_FOUND for an unknown account", async () => {
    const deps = makeDeps({ store: { target: async () => null } });
    expect(await signOutEverywhere(deps, ADMIN, base)).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
  });
});

describe("signOutEverywhere", () => {
  it("ends the sessions, records the security event and needs no password", async () => {
    const deps = makeDeps();
    const result = await signOutEverywhere(deps, ADMIN, base);
    expect(result).toEqual({ success: true, data: { sessions: 2 } });
    expect(deps.store.signOutEverywhere).toHaveBeenCalledWith(TARGET_ID, REASON, ADMIN);
    expect(deps.auth.confirmPassword).not.toHaveBeenCalled();
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "support.sign_out", actorAccountId: ADMIN_ID }));
  });
});

describe("admin password re-check (confirmAdmin)", () => {
  it("spends a fail-closed budget of 5 per 15 minutes BEFORE asking Auth", async () => {
    const deps = makeDeps({ blockedBuckets: [RATE_LIMITS.supportReauthAdmin.bucket] });
    const result = await sendPasswordReset(deps, ADMIN, withPassword);
    expect(result).toMatchObject({ success: false, error: { code: "RATE_LIMITED", retryAfterSeconds: 600 } });
    expect(deps.auth.confirmPassword).not.toHaveBeenCalled();
    expect(deps.limiter.hit).toHaveBeenCalledWith([{ rule: RATE_LIMITS.supportReauthAdmin, key: ADMIN_ID }], { failClosed: true });
    expect(RATE_LIMITS.supportReauthAdmin).toMatchObject({ limit: 5, windowSeconds: 900 });
  });

  it("a wrong password is a warning; the third one inside the window is critical", async () => {
    const wrong = { auth: { confirmPassword: async () => "wrong" as const } };
    const first = makeDeps(wrong);
    await sendPasswordReset(first, ADMIN, withPassword);
    expect(first.limiter.hit).toHaveBeenCalledWith([{ rule: RATE_LIMITS.supportReauthMissAdmin, key: ADMIN_ID }]);
    expect(first.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "support.reauth_failed", severity: "warning", metadata: { acao: "password_reset" } }));
    expect(RATE_LIMITS.supportReauthMissAdmin).toMatchObject({ limit: 2, windowSeconds: 900 });

    const third = makeDeps({ ...wrong, blockedBuckets: [RATE_LIMITS.supportReauthMissAdmin.bucket] });
    await sendPasswordReset(third, ADMIN, withPassword);
    expect(third.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "support.reauth_failed", severity: "critical", actorAccountId: ADMIN_ID }));
  });

  it("a right password records no failure and does not count a miss", async () => {
    const deps = makeDeps();
    await sendPasswordReset(deps, ADMIN, withPassword);
    expect(deps.limiter.hit).not.toHaveBeenCalledWith([{ rule: RATE_LIMITS.supportReauthMissAdmin, key: ADMIN_ID }]);
    expect(deps.events.record).not.toHaveBeenCalledWith(expect.objectContaining({ kind: "support.reauth_failed" }));
  });
});

describe("sendPasswordReset", () => {
  it("re-checks the admin password, audits, then sends the recovery e-mail to the stored address", async () => {
    const deps = makeDeps();
    const result = await sendPasswordReset(deps, ADMIN, withPassword);
    expect(result).toEqual({ success: true, data: { sent: true } });
    expect(deps.auth.confirmPassword).toHaveBeenCalledWith(ADMIN.email, "senha-do-admin");
    expect(deps.store.recordPasswordReset).toHaveBeenCalledWith(TARGET_ID, REASON, ADMIN);
    expect(deps.auth.sendRecovery).toHaveBeenCalledWith(TARGET.email);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "support.password_reset" }));
  });

  it("answers the field adminPassword when the password is wrong and sends nothing", async () => {
    const deps = makeDeps({ auth: { confirmPassword: async () => "wrong" } });
    const result = await sendPasswordReset(deps, ADMIN, withPassword);
    expect(result).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED", fields: { adminPassword: ["Senha incorreta."] } } });
    expect(deps.store.recordPasswordReset).not.toHaveBeenCalled();
    expect(deps.auth.sendRecovery).not.toHaveBeenCalled();
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "support.reauth_failed" }));
  });

  it("passes Auth throttling on as RATE_LIMITED", async () => {
    const deps = makeDeps({ auth: { confirmPassword: async () => "rate_limited" } });
    expect(await sendPasswordReset(deps, ADMIN, withPassword)).toMatchObject({ success: false, error: { code: "RATE_LIMITED" } });
  });

  it("requires the password field", async () => {
    const result = await sendPasswordReset(makeDeps(), ADMIN, base);
    expect(result).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED", fields: { adminPassword: expect.any(Array) } } });
  });

  it.each(["invited", "suspended"] as const)("refuses a %s account", async (status) => {
    const deps = makeDeps({ store: { target: async () => ({ ...TARGET, status }) } });
    expect(await sendPasswordReset(deps, ADMIN, withPassword)).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED" } });
    expect(deps.auth.confirmPassword).not.toHaveBeenCalled();
    expect(deps.auth.sendRecovery).not.toHaveBeenCalled();
  });
});

describe("setAccountStatus", () => {
  const suspend = { ...withPassword, status: "suspended" };

  it("suspends with the password and records the event", async () => {
    const deps = makeDeps();
    expect(await setAccountStatus(deps, ADMIN, suspend)).toEqual({ success: true, data: { status: "suspended" } });
    expect(deps.store.setStatus).toHaveBeenCalledWith(TARGET_ID, "suspended", REASON, ADMIN);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "support.suspend" }));
  });

  it("refuses to suspend yourself", async () => {
    const deps = makeDeps({ store: { target: async () => ({ ...TARGET, id: ADMIN_ID }) } });
    const result = await setAccountStatus(deps, ADMIN, { ...suspend, accountId: ADMIN_ID });
    expect(result).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED", message: "Você não pode suspender a própria conta." } });
    expect(deps.store.setStatus).not.toHaveBeenCalled();
  });

  it("maps the database refusal for the last super admin", async () => {
    const deps = makeDeps({ store: { setStatus: async () => "last_super_admin" } });
    expect(await setAccountStatus(deps, ADMIN, suspend)).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED", message: expect.stringContaining("última conta de super admin") } });
    expect(deps.events.record).not.toHaveBeenCalledWith(expect.objectContaining({ kind: "support.suspend" }));
  });

  it("asks for the password when suspending and checks it", async () => {
    const deps = makeDeps();
    expect(await setAccountStatus(deps, ADMIN, { ...suspend, adminPassword: "" })).toMatchObject({ success: false, error: { fields: { adminPassword: ["Informe a sua senha."] } } });
    const wrong = makeDeps({ auth: { confirmPassword: async () => "wrong" } });
    expect(await setAccountStatus(wrong, ADMIN, suspend)).toMatchObject({ success: false, error: { fields: { adminPassword: ["Senha incorreta."] } } });
    expect(wrong.store.setStatus).not.toHaveBeenCalled();
  });

  it("reactivating also needs the admin password (owner decision)", async () => {
    const suspended = { store: { target: async () => ({ ...TARGET, status: "suspended" as const }) } };
    const deps = makeDeps(suspended);
    expect(await setAccountStatus(deps, ADMIN, { ...base, adminPassword: "", status: "active" })).toMatchObject({ success: false, error: { fields: { adminPassword: ["Informe a sua senha."] } } });
    expect(deps.store.setStatus).not.toHaveBeenCalled();
    const wrong = makeDeps({ ...suspended, auth: { confirmPassword: async () => "wrong" } });
    expect(await setAccountStatus(wrong, ADMIN, { ...withPassword, status: "active" })).toMatchObject({ success: false, error: { fields: { adminPassword: ["Senha incorreta."] } } });
    expect(wrong.store.setStatus).not.toHaveBeenCalled();

    const result = await setAccountStatus(deps, ADMIN, { ...withPassword, status: "active" });
    expect(result).toEqual({ success: true, data: { status: "active" } });
    expect(deps.auth.confirmPassword).toHaveBeenCalledWith(ADMIN.email, "senha-do-admin");
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "support.reactivate" }));
  });

  it("kicks delivery of the notice after a status change and after a sign-out, never after a refusal", async () => {
    const ok = makeDeps();
    await setAccountStatus(ok, ADMIN, suspend);
    expect(ok.deliverSoon).toHaveBeenCalledOnce();
    const refused = makeDeps({ store: { setStatus: async () => "last_super_admin" } });
    await setAccountStatus(refused, ADMIN, suspend);
    expect(refused.deliverSoon).not.toHaveBeenCalled();
    const out = makeDeps();
    await signOutEverywhere(out, ADMIN, base);
    expect(out.deliverSoon).toHaveBeenCalledOnce();
  });

  it("refuses an invited account and a no-op change", async () => {
    const invited = makeDeps({ store: { target: async () => ({ ...TARGET, status: "invited" }) } });
    expect(await setAccountStatus(invited, ADMIN, suspend)).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED" } });
    expect(await setAccountStatus(makeDeps(), ADMIN, { ...withPassword, status: "active" })).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED" } });
  });
});

describe("resendInvite", () => {
  const invited = { store: { target: async () => ({ ...TARGET, status: "invited" as const }) } };

  it("queues the invite and kicks delivery", async () => {
    const deps = makeDeps(invited);
    expect(await resendInvite(deps, ADMIN, base)).toEqual({ success: true, data: { queued: true } });
    expect(deps.store.resendInvite).toHaveBeenCalledWith(TARGET_ID, REASON, ADMIN);
    expect(deps.deliverSoon).toHaveBeenCalled();
  });

  it("refuses an account that already activated", async () => {
    const deps = makeDeps();
    expect(await resendInvite(deps, ADMIN, base)).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED" } });
    expect(deps.store.resendInvite).not.toHaveBeenCalled();
  });

  it("handles the account activating meanwhile", async () => {
    const deps = makeDeps({ store: { ...invited.store, resendInvite: async () => "not_invited" } });
    expect(await resendInvite(deps, ADMIN, base)).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED" } });
    expect(deps.deliverSoon).not.toHaveBeenCalled();
  });
});
