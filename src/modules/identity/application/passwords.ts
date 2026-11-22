import { z } from "zod";
import { RATE_LIMITS, type RateCheck } from "@/modules/security";
import { DEMO_NO_EMAIL, DEMO_NO_PASSWORD_CHANGE } from "@/shared/domain/demo";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { newPasswordSchema, parseLoginIdentifier } from "../domain/credentials";
import { recentLinkLogin } from "../domain/link-login";
import { accountKey, padTo, subjectTag, type IdentityDeps, type RequestInfo } from "./deps";
import { throttledMessage } from "./login";
import { liveLinkSession } from "./session-gate";

const RECOVERY_FLOOR_MS = 900;
export const LINK_EXPIRED_MESSAGE = "Este link expirou. Peça um novo para continuar.";

/**
 * US2.4 — same response whether or not the account exists, in the same time: the email is sent
 * after the response (AUTH-5), so its latency reveals nothing. Active and still-invited accounts
 * get a recovery link; suspended or unknown ones get nothing. Email and CPF of one person share
 * one budget (D98); the global ceiling bounds the emails actually sent (M7).
 */
export async function requestRecovery(deps: IdentityDeps, raw: { identifier: string }, request: RequestInfo): Promise<Result<{ sent: true }>> {
  // D121: no e-mail leaves the demo, and saying so reveals nothing (every account is fictional).
  if (deps.demo) return fail("UNAVAILABLE", { message: DEMO_NO_EMAIL });
  const startedAt = deps.now();
  const identifier = parseLoginIdentifier(raw.identifier ?? "");
  if (!identifier) return fail("VALIDATION_FAILED", { fields: { identifier: ["Informe um e-mail ou um CPF válido."] } });
  const typedEmail = identifier.kind === "email" ? identifier.email : await deps.store.loginEmailForCpf(deps.digest(identifier.cpf, "cpf"));
  const key = accountKey(typedEmail, identifier);

  const checks: RateCheck[] = [{ rule: RATE_LIMITS.recoveryAccount, key }];
  if (request.ip) checks.push({ rule: RATE_LIMITS.recoveryIp, key: request.ip });
  const verdict = await deps.limiter.hit(checks);
  if (!verdict.allowed) {
    await deps.events.record({ kind: "rate_limit.recovery", severity: "warning", statusCode: 429, ip: request.ip, path: "/esqueci-senha", message: `conta ${subjectTag(deps, key)}` });
    return fail("RATE_LIMITED", { message: throttledMessage(verdict.retryAfterSeconds), retryAfterSeconds: verdict.retryAfterSeconds });
  }

  const account = typedEmail ? await deps.store.accountByEmail(typedEmail) : null;
  if (account && account.status !== "suspended") {
    // Counted only for real sends, and never surfaced: a refusal here would reveal the account.
    const global = await deps.limiter.hit([{ rule: RATE_LIMITS.recoveryGlobal, key: "all" }]);
    if (global.allowed) deps.defer(() => deps.mailer.sendRecovery(account.email));
    else await deps.events.record({ kind: "rate_limit.recovery_global", severity: "critical", statusCode: 429, ip: request.ip, path: "/esqueci-senha", message: `conta ${subjectTag(deps, key)}` });
  } else {
    await deps.events.record({ kind: "auth.recovery_ignored", ip: request.ip, path: "/esqueci-senha", message: `conta ${subjectTag(deps, key)}`, metadata: { motivo: account ? "suspensa" : "inexistente" } });
  }

  await padTo(deps, startedAt, RECOVERY_FLOOR_MS);
  return ok({ sent: true });
}

/**
 * US2.4 — new password from a recovery link: a live session born from the link less than 30 min
 * ago, on an active account (AUTH-7). A still-invited account sets its password in the invite step.
 */
export async function resetPassword(deps: IdentityDeps, raw: { password: string; passwordConfirm: string }, request: RequestInfo): Promise<Result<{ redirectTo: string }>> {
  const gate = await liveLinkSession(deps, "active", "Conclua a ativação da sua conta pelo link do convite.");
  if (!gate.success) return gate;
  const { claims } = gate.data;
  if (!recentLinkLogin(claims.amr, deps.now() / 1000)) return fail("PRECONDITION_FAILED", { message: LINK_EXPIRED_MESSAGE });
  const parsed = newPasswordSchema.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);

  if ((await deps.session.updatePassword(parsed.data.password)) === "rejected") {
    return fail("VALIDATION_FAILED", { fields: { password: ["Escolha uma senha diferente e mais forte."] } });
  }
  await deps.store.recordPasswordChange(claims.accountId, "reset", request.ip);
  await deps.session.signOut("others");
  await deps.events.record({ kind: "auth.password_reset", actorAccountId: claims.accountId, ip: request.ip, path: "/redefinir-senha" });
  return ok({ redirectTo: "/escolher-perfil" });
}

const changeInput = z
  .object({ currentPassword: z.string().min(1, "Informe sua senha atual.").max(200), password: z.string(), passwordConfirm: z.string() })
  .superRefine((v, ctx) => {
    const next = newPasswordSchema.safeParse(v);
    if (!next.success) for (const issue of next.error.issues) ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
    if (v.password === v.currentPassword) ctx.addIssue({ code: "custom", path: ["password"], message: "A nova senha precisa ser diferente da atual." });
  });

/** US2.5 — requires the current password; 5 attempts per 15 min; other sessions are revoked. */
export async function changePassword(
  deps: IdentityDeps,
  raw: z.input<typeof changeInput>,
  actor: { accountId: string; email: string },
  request: RequestInfo,
): Promise<Result<{ changed: true }>> {
  // D121: a changed demo password would break the one-click login until the nightly reset.
  if (deps.demo) return fail("UNAVAILABLE", { message: DEMO_NO_PASSWORD_CHANGE });
  const parsed = changeInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);

  const verdict = await deps.limiter.hit([{ rule: RATE_LIMITS.passwordChangeAccount, key: actor.accountId }]);
  if (!verdict.allowed) return fail("RATE_LIMITED", { message: throttledMessage(verdict.retryAfterSeconds), retryAfterSeconds: verdict.retryAfterSeconds });

  const outcome = await deps.mailer.changePasswordWithCurrent(actor.email, parsed.data.currentPassword, parsed.data.password);
  if (outcome === "wrong_current") {
    await deps.events.record({ kind: "auth.password_change_failed", severity: "warning", actorAccountId: actor.accountId, ip: request.ip, path: "/conta/senha" });
    return fail("VALIDATION_FAILED", { fields: { currentPassword: ["Senha atual incorreta."] } });
  }
  if (outcome === "rejected") return fail("VALIDATION_FAILED", { fields: { password: ["Escolha uma senha diferente e mais forte."] } });
  await deps.store.recordPasswordChange(actor.accountId, "change", request.ip);
  await deps.session.signOut("others");
  return ok({ changed: true });
}
