import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { startActivation } from "@/modules/identity/application/activation";
import { demoLogin } from "@/modules/identity/application/demo-login";
import { requestEmailChange } from "@/modules/identity/application/email-change";
import { login } from "@/modules/identity/application/login";
import { changePassword, requestRecovery } from "@/modules/identity/application/passwords";
import { RATE_LIMITS } from "@/modules/security";
import { DEMO_EMAIL_ONLY, DEMO_PERSONAS, demoPersonaEmail, demoPersonaSchema, isDemoEmail } from "@/shared/domain/demo";
import { demoPassword } from "@/shared/infrastructure/crypto/demo-login";
import { fakeDeps, REQUEST } from "./fakes";

const SECRET = "0123456789abcdef0123456789abcdef-secret";
const ACCOUNT = "33333333-3333-4333-8333-333333333333";

describe("demoPassword (D121)", () => {
  it("is Dz + 32 base64url chars of HMAC-SHA256 + 9, per e-mail", () => {
    const email = "aluno@demo.izcool.com.br";
    const mac = createHmac("sha256", Buffer.from(SECRET, "utf8")).update(Buffer.from(`izcool-demo-login\u0000${email}`, "utf8")).digest("base64url");
    const expected = `Dz${mac.slice(0, 32)}9`;
    expect(demoPassword(SECRET, email)).toBe(expected);
    expect(expected).toHaveLength(35);
    expect(demoPassword(SECRET, "loja@demo.izcool.com.br")).not.toBe(expected);
    expect(demoPassword(`${SECRET}x`, email)).not.toBe(expected);
  });

  it("has five personas with the agreed e-mails", () => {
    expect(DEMO_PERSONAS.map((p) => p.email)).toEqual(["aluno", "coordenacao", "secretaria", "loja", "rede"].map((k) => `${k}@demo.izcool.com.br`));
    expect(demoPersonaEmail("rede")).toBe("rede@demo.izcool.com.br");
    expect(demoPersonaEmail("admin")).toBeNull();
  });
});

function demoDeps(overrides: Parameters<typeof fakeDeps>[0] = {}) {
  const made = fakeDeps(overrides);
  made.deps.demo = { passwordFor: (email) => demoPassword(SECRET, email) };
  return made;
}

describe("demoLogin (D121)", () => {
  it("is a 404 when demo mode is off", async () => {
    const { deps } = fakeDeps();
    expect(await demoLogin(deps, { persona: "aluno" }, REQUEST)).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
    expect(deps.session.signInWithPassword).not.toHaveBeenCalled();
  });

  it("only accepts a persona key", async () => {
    const { deps } = demoDeps();
    for (const persona of ["admin", "aluno@demo.izcool.com.br", "", undefined]) {
      expect(await demoLogin(deps, { persona }, REQUEST)).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
    }
    expect(deps.session.signInWithPassword).not.toHaveBeenCalled();
  });

  it("signs in with the persona e-mail and the derived password, rate-limited like the login", async () => {
    const { deps } = demoDeps({ session: { signInWithPassword: vi.fn(async () => "ok" as const) } });
    expect(await demoLogin(deps, { persona: "loja" }, REQUEST)).toEqual({ success: true, data: { redirectTo: "/escolher-perfil" } });
    expect(deps.session.signInWithPassword).toHaveBeenCalledWith("loja@demo.izcool.com.br", demoPassword(SECRET, "loja@demo.izcool.com.br"), { sessionOnly: true });
    // Only the per-IP and account+IP buckets: no account-wide one a stranger could use to lock a persona.
    expect(deps.limiter.hit).toHaveBeenCalledTimes(1);
    expect(vi.mocked(deps.limiter.hit).mock.calls[0]![0]).toEqual([
      { rule: RATE_LIMITS.loginAccountIp, key: `loja@demo.izcool.com.br|${REQUEST.ip}` },
      { rule: RATE_LIMITS.loginIp, key: REQUEST.ip },
    ]);
  });

  it("answers a typed error when the account is not there (nightly reset)", async () => {
    const { deps } = demoDeps();
    expect(await demoLogin(deps, { persona: "aluno" }, REQUEST)).toMatchObject({
      success: false,
      error: { code: "UNAVAILABLE", message: "Não foi possível entrar na demonstração agora. Tente de novo em alguns minutos." },
    });
  });

  it("stops at the limiter before Auth", async () => {
    const { deps } = demoDeps({ limiter: { hit: vi.fn(async () => ({ allowed: false, retryAfterSeconds: 30 })) } });
    expect(await demoLogin(deps, { persona: "aluno" }, REQUEST)).toMatchObject({ success: false, error: { code: "RATE_LIMITED" } });
    expect(deps.session.signInWithPassword).not.toHaveBeenCalled();
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "rate_limit.login", statusCode: 429 }));
  });

  it("the typed login form is a 404 in the demo, so nobody can burn a persona's limits", async () => {
    const { deps } = demoDeps();
    const r = await login(deps, { identifier: "aluno@demo.izcool.com.br", password: "errada", remember: false }, REQUEST);
    expect(r).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
    expect(deps.limiter.hit).not.toHaveBeenCalled();
    expect(deps.session.signInWithPassword).not.toHaveBeenCalled();
  });

  it("persona keys are derived from the list", () => {
    for (const persona of DEMO_PERSONAS) expect(demoPersonaSchema.safeParse(persona.key).success).toBe(true);
    expect(demoPersonaSchema.safeParse("admin").success).toBe(false);
  });
});

describe("isDemoEmail (D121)", () => {
  it("accepts only the fictitious domain, case-insensitively", () => {
    expect(isDemoEmail("aluno@demo.izcool.com.br")).toBe(true);
    expect(isDemoEmail(" Loja@DEMO.IZCOOL.COM.BR ")).toBe(true);
    for (const bad of ["maria@gmail.com", "x@demo.izcool.com.br.evil.com", "x@evil.com#@demo.izcool.com.br", "@demo.izcool.com.br", "demo.izcool.com.br", "x@sub.demo.izcool.com.br", ""]) {
      expect(isDemoEmail(bad)).toBe(false);
    }
  });
});

describe("activation in the demo (D121)", () => {
  const input = { code: "ABCD-EFGH", cpf: "529.982.247-25", birthDate: "05/05/2005", email: "Novo@Mail.com" };

  it("refuses an e-mail outside the demo domain on the e-mail field, before any lookup", async () => {
    const { deps } = demoDeps();
    const r = await startActivation(deps, input, REQUEST, "2026-09-28");
    expect(r).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED", fields: { email: [DEMO_EMAIL_ONLY] } } });
    expect(deps.store.matchActivation).not.toHaveBeenCalled();
    expect(deps.directory.invite).not.toHaveBeenCalled();
  });
});

describe("no e-mail and no password change in the demo (D121)", () => {
  it("recovery says the demo sends no e-mail", async () => {
    const { deps } = demoDeps();
    expect(await requestRecovery(deps, { identifier: "maria@escola.com" }, REQUEST)).toMatchObject({ success: false, error: { message: "Na demonstração, e-mails não são enviados." } });
    expect(deps.mailer.sendRecovery).not.toHaveBeenCalled();
  });

  it("e-mail change says the demo sends no e-mail", async () => {
    const { deps } = demoDeps();
    const actor = { accountId: ACCOUNT, email: "maria@escola.com", requestIp: null };
    expect(await requestEmailChange(deps, actor, { email: "novo@escola.com", currentPassword: "x" })).toMatchObject({ success: false, error: { message: "Na demonstração, e-mails não são enviados." } });
    expect(deps.mailer.requestEmailChange).not.toHaveBeenCalled();
  });

  it("password change is blocked", async () => {
    const { deps } = demoDeps();
    const r = await changePassword(deps, { currentPassword: "a", password: "NovaSenha123", passwordConfirm: "NovaSenha123" }, { accountId: ACCOUNT, email: "maria@escola.com" }, REQUEST);
    expect(r).toMatchObject({ success: false, error: { message: "Na demonstração, a senha não pode ser trocada." } });
    expect(deps.mailer.changePasswordWithCurrent).not.toHaveBeenCalled();
  });
});
