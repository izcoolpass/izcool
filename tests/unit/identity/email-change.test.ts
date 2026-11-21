import { describe, expect, it, vi } from "vitest";
import { confirmEmailLink } from "@/modules/identity/application/email-link";
import { EMAIL_SAME_MESSAGE, requestEmailChange } from "@/modules/identity/application/email-change";
import { RATE_LIMITS } from "@/modules/security/application/limits";
import { ACCOUNT, fakeDeps, REQUEST } from "./fakes";

const actor = { accountId: ACCOUNT, email: "maria@escola.com", requestIp: REQUEST.ip };
const input = { email: "  Novo@Escola.com ", currentPassword: "segredo-1234" };
// The fake clock starts at this instant (see fakes.ts).
const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

function fieldsOf(result: Awaited<ReturnType<typeof requestEmailChange>>) {
  return result.success ? null : result.error.fields;
}

describe("requestEmailChange (D115)", () => {
  it("sends the link to the normalized new address after re-authenticating with the current password", async () => {
    const { deps } = fakeDeps();
    const result = await requestEmailChange(deps, actor, input);
    expect(result).toEqual({ success: true, data: { sentTo: "novo@escola.com" } });
    expect(deps.mailer.requestEmailChange).toHaveBeenCalledWith("maria@escola.com", "segredo-1234", "novo@escola.com");
    expect(vi.mocked(deps.limiter.hit).mock.calls[0]![0]).toEqual([
      { rule: RATE_LIMITS.emailChangeAccount, key: ACCOUNT },
      { rule: RATE_LIMITS.emailChangeAccountDaily, key: ACCOUNT },
    ]);
  });

  it("rejects an invalid address before spending the limit", async () => {
    const { deps } = fakeDeps();
    const result = await requestEmailChange(deps, actor, { email: "isso-nao-e-email", currentPassword: "x" });
    expect(result.success ? null : result.error.code).toBe("VALIDATION_FAILED");
    expect(deps.limiter.hit).not.toHaveBeenCalled();
  });

  it("stops when rate limited and records the event", async () => {
    const { deps } = fakeDeps({ limiter: { hit: async () => ({ allowed: false, retryAfterSeconds: 600 }) } });
    const result = await requestEmailChange(deps, actor, input);
    expect(result.success ? null : result.error).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 600 });
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "rate_limit.email_change" }));
    expect(deps.mailer.requestEmailChange).not.toHaveBeenCalled();
  });

  it("refuses inside the 30-day window and says when the next change opens", async () => {
    const { deps } = fakeDeps({ store: { emailChangeState: async () => ({ email: "maria@escola.com", emailChangedAt: new Date(NOW - 10 * DAY) }) } });
    const result = await requestEmailChange(deps, actor, input);
    expect(result.success ? null : result.error).toMatchObject({ code: "PRECONDITION_FAILED", message: "Você poderá trocar o e-mail de novo em 04/02/2027." });
    expect(deps.mailer.requestEmailChange).not.toHaveBeenCalled();
  });

  it("allows the change once 30 days have passed", async () => {
    const { deps } = fakeDeps({ store: { emailChangeState: async () => ({ email: "maria@escola.com", emailChangedAt: new Date(NOW - 31 * DAY) }) } });
    expect((await requestEmailChange(deps, actor, input)).success).toBe(true);
  });

  it("refuses the same e-mail, also by canonical Gmail form", async () => {
    const { deps } = fakeDeps({ store: { emailChangeState: async () => ({ email: "pedagogico.x@gmail.com", emailChangedAt: null }) } });
    const result = await requestEmailChange(deps, actor, { email: "pedagogicox+1@gmail.com", currentPassword: "x" });
    expect(fieldsOf(result)).toEqual({ email: [EMAIL_SAME_MESSAGE] });
  });

  it("never reveals whether an address is taken before the password is checked", async () => {
    const { deps } = fakeDeps({
      store: { accountByEmail: async () => ({ id: "other", status: "active", email: "novo@escola.com" }) },
      mailer: { requestEmailChange: async () => "wrong_current" },
    });
    const result = await requestEmailChange(deps, actor, input);
    expect(fieldsOf(result)).toEqual({ currentPassword: ["Senha atual incorreta."] });
  });

  it("answers a wrong current password on its field and records a security event", async () => {
    const { deps } = fakeDeps({ mailer: { requestEmailChange: async () => "wrong_current" } });
    const result = await requestEmailChange(deps, actor, input);
    expect(fieldsOf(result)).toEqual({ currentPassword: ["Senha atual incorreta."] });
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.email_change_failed", severity: "warning" }));
  });

  it("answers an address Auth considers invalid on the e-mail field", async () => {
    const { deps } = fakeDeps({ mailer: { requestEmailChange: async () => "invalid" } });
    const result = await requestEmailChange(deps, actor, input);
    expect(result.success ? null : result.error.code).toBe("VALIDATION_FAILED");
    expect(fieldsOf(result)).toEqual({ email: ["Informe um e-mail válido."] });
  });

  it.each([
    ["exists", "CONFLICT"],
    ["rate_limited", "RATE_LIMITED"],
    ["failed", "UNAVAILABLE"],
  ] as const)("maps the Auth outcome %s to %s", async (outcome, code) => {
    const { deps } = fakeDeps({ mailer: { requestEmailChange: async () => outcome } });
    const result = await requestEmailChange(deps, actor, input);
    expect(result.success ? null : result.error.code).toBe(code);
  });
});

describe("confirmEmailLink · email_change (D115)", () => {
  const link = { tokenHash: "a".repeat(56), type: "email_change" };

  it("applies the confirmed address and lands on the account page", async () => {
    const { deps } = fakeDeps();
    const result = await confirmEmailLink(deps, link, REQUEST);
    expect(result).toEqual({ success: true, data: { redirectTo: "/conta/senha?email=alterado" } });
    expect(deps.store.applyEmailChange).toHaveBeenCalledWith(ACCOUNT, "novo@escola.com");
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.email_changed" }));
    expect(deps.directory.setEmail).not.toHaveBeenCalled();
  });

  it.each(["too_soon", "taken", "same"] as const)("reverts Auth to the app e-mail when the database says %s", async (status) => {
    const { deps } = fakeDeps({ store: { applyEmailChange: async () => ({ status, appEmail: "maria@escola.com" }) } });
    const result = await confirmEmailLink(deps, link, REQUEST);
    expect(result).toEqual({ success: true, data: { redirectTo: "/conta/senha?email=recusado" } });
    expect(deps.directory.setEmail).toHaveBeenCalledWith(ACCOUNT, "maria@escola.com");
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.email_change_refused", metadata: { motivo: status, sessao: true } }));
  });

  it("raises a critical event when the revert itself fails", async () => {
    const { deps } = fakeDeps({ store: { applyEmailChange: async () => ({ status: "taken", appEmail: "maria@escola.com" }) }, directory: { setEmail: async () => false } });
    await confirmEmailLink(deps, link, REQUEST);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.email_change_out_of_sync", severity: "critical" }));
  });

  it("does not apply when Auth still holds the old e-mail (first of two confirmations)", async () => {
    const { deps } = fakeDeps({ session: { verifyEmailLink: async () => ({ user: { id: ACCOUNT, email: "Maria@escola.com" }, sessionIssued: false }) } });
    const result = await confirmEmailLink(deps, link, REQUEST);
    expect(result).toEqual({ success: true, data: { redirectTo: "/conta/senha?email=pendente" } });
    expect(deps.store.applyEmailChange).not.toHaveBeenCalled();
    expect(deps.directory.setEmail).not.toHaveBeenCalled();
  });

  it("uses the user from the verify response, not a second lookup", async () => {
    const other = "55555555-5555-4555-8555-555555555555";
    const { deps } = fakeDeps({ session: { verifyEmailLink: async () => ({ user: { id: other, email: "outro@escola.com" }, sessionIssued: true }) } });
    await confirmEmailLink(deps, link, REQUEST);
    expect(deps.store.emailChangeState).toHaveBeenCalledWith(other);
    expect(deps.store.applyEmailChange).toHaveBeenCalledWith(other, "outro@escola.com");
  });

  it("reverts Auth when the database call throws", async () => {
    const { deps } = fakeDeps({ store: { applyEmailChange: async () => { throw new Error("23505"); } } });
    const result = await confirmEmailLink(deps, link, REQUEST);
    expect(result).toEqual({ success: true, data: { redirectTo: "/conta/senha?email=recusado" } });
    expect(deps.directory.setEmail).toHaveBeenCalledWith(ACCOUNT, "maria@escola.com");
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.email_change_refused" }));
  });

  it("is critical when the app e-mail cannot be read, because Auth cannot be reverted", async () => {
    const { deps } = fakeDeps({ store: { emailChangeState: async () => null } });
    const result = await confirmEmailLink(deps, link, REQUEST);
    expect(result).toEqual({ success: true, data: { redirectTo: "/conta/senha?email=recusado" } });
    expect(deps.directory.setEmail).not.toHaveBeenCalled();
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.email_change_out_of_sync", severity: "critical" }));
  });

  it("is critical when verify returns no user", async () => {
    const { deps } = fakeDeps({ session: { verifyEmailLink: async () => ({ user: null, sessionIssued: false }) } });
    const result = await confirmEmailLink(deps, link, REQUEST);
    expect(result).toEqual({ success: true, data: { redirectTo: "/conta/senha?email=recusado" } });
    expect(deps.store.applyEmailChange).not.toHaveBeenCalled();
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "auth.email_change_out_of_sync", severity: "critical" }));
  });

  it("treats a rejected token as an expired link and applies nothing", async () => {
    const { deps } = fakeDeps({ session: { verifyEmailLink: async () => null } });
    expect((await confirmEmailLink(deps, link, REQUEST)).success).toBe(false);
    expect(deps.store.applyEmailChange).not.toHaveBeenCalled();
  });
});
