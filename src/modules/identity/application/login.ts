import { z } from "zod";
import { RATE_LIMITS, formatWait, type RateCheck } from "@/modules/security";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { safeReturnPath } from "@/shared/kernel/return-path";
import { parseLoginIdentifier } from "../domain/credentials";
import { accountIpKey, accountKey, padTo, subjectTag, type IdentityDeps, type RequestInfo } from "./deps";

export const LOGIN_FLOOR_MS = 900;
export const GENERIC_LOGIN_ERROR = "E-mail, CPF ou senha incorretos.";

export const loginInput = z.object({
  identifier: z.string().trim().min(1, "Informe seu e-mail ou CPF.").max(254),
  password: z.string().min(1, "Informe sua senha.").max(200),
  remember: z.boolean(),
  next: z.string().max(300).nullish(),
});
export type LoginInput = z.input<typeof loginInput>;

export function throttledMessage(seconds: number): string {
  return `Muitas tentativas seguidas. Por segurança, aguarde ${formatWait(seconds)} e tente de novo.`;
}

/**
 * US2.1 — email or CPF + password. Unknown account and wrong password are indistinguishable in
 * message AND time (V29). The identifier is first resolved to its account (D98), then limits run
 * before Auth, so a blocked attempt never reaches it:
 * 1. per (account, IP) — strict — and per IP;
 * 2. only if 1 passed, the looser per-account ceiling. A stranger hammering one account from one IP
 *    burns their own budget, not the owner's (M4).
 */
export async function login(deps: IdentityDeps, raw: LoginInput, request: RequestInfo): Promise<Result<{ redirectTo: string }>> {
  // D121: the demo signs in through demoLogin only; this form must not let anyone burn a persona's limits.
  if (deps.demo) return fail("NOT_FOUND");
  const startedAt = deps.now();
  const parsed = loginInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const input = parsed.data;

  const identifier = parseLoginIdentifier(input.identifier);
  if (!identifier) return fail("VALIDATION_FAILED", { fields: { identifier: ["Informe um e-mail ou um CPF válido."] } });
  // D114: Auth keeps the exact stored address, so any typed Gmail variant signs in with the stored one.
  const email =
    identifier.kind === "email"
      ? ((await deps.store.accountByEmail(identifier.email))?.email ?? null)
      : await deps.store.loginEmailForCpf(deps.digest(identifier.cpf, "cpf"));
  const account = accountKey(email, identifier);
  const tag = subjectTag(deps, account);

  const strict: RateCheck[] = [{ rule: RATE_LIMITS.loginAccountIp, key: accountIpKey(account, request.ip) }];
  if (request.ip) strict.push({ rule: RATE_LIMITS.loginIp, key: request.ip });
  let verdict = await deps.limiter.hit(strict);
  if (verdict.allowed) verdict = await deps.limiter.hit([{ rule: RATE_LIMITS.loginAccount, key: account }]);
  if (!verdict.allowed) {
    await deps.events.record({ kind: "rate_limit.login", severity: "warning", statusCode: 429, ip: request.ip, userAgent: request.userAgent, path: "/login", message: `conta ${tag}` });
    return fail("RATE_LIMITED", { message: throttledMessage(verdict.retryAfterSeconds), retryAfterSeconds: verdict.retryAfterSeconds });
  }

  const outcome = email ? await deps.session.signInWithPassword(email, input.password, { sessionOnly: !input.remember }) : "invalid";

  if (outcome === "throttled") {
    await deps.events.record({ kind: "rate_limit.login", severity: "warning", statusCode: 429, ip: request.ip, path: "/login", message: `conta ${tag} (auth)` });
    return fail("RATE_LIMITED", { message: throttledMessage(60), retryAfterSeconds: 60 });
  }
  if (outcome === "invalid") {
    await deps.events.record({ kind: "auth.login_failed", severity: "info", statusCode: 401, ip: request.ip, userAgent: request.userAgent, path: "/login", message: `conta ${tag}`, metadata: { via: identifier.kind } });
    await padTo(deps, startedAt, LOGIN_FLOOR_MS);
    return fail("UNAUTHENTICATED", { message: GENERIC_LOGIN_ERROR });
  }

  return ok({ redirectTo: safeReturnPath(input.next) ?? "/escolher-perfil" });
}
