import { z } from "zod";
import { RATE_LIMITS, type RateCheck } from "@/modules/security";
import { DEMO_LOGIN_FAILED, demoPersonaEmail, demoPersonaSchema } from "@/shared/domain/demo";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { accountIpKey, type IdentityDeps, type RequestInfo } from "./deps";
import { throttledMessage } from "./login";

const demoLoginInput = z.object({ persona: demoPersonaSchema });

/**
 * D121 — one click, no typed credentials. The client sends a persona KEY only; the e-mail comes from
 * the fixed list and the password is derived on the server from DEMO_LOGIN_SECRET. Off unless demo
 * mode is on. Same limiter keys as the normal login, and the session is the same one `login` opens.
 */
export async function demoLogin(deps: IdentityDeps, raw: { persona: unknown }, request: RequestInfo): Promise<Result<{ redirectTo: string }>> {
  if (!deps.demo) return fail("NOT_FOUND");
  const parsed = demoLoginInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const email = demoPersonaEmail(parsed.data.persona);
  if (!email) return fail("NOT_FOUND");

  const strict: RateCheck[] = [{ rule: RATE_LIMITS.loginAccountIp, key: accountIpKey(email, request.ip) }];
  if (request.ip) strict.push({ rule: RATE_LIMITS.loginIp, key: request.ip });
  // No account-wide bucket here: it would let a stranger lock a persona for everyone.
  const verdict = await deps.limiter.hit(strict);
  if (!verdict.allowed) {
    await deps.events.record({ kind: "rate_limit.login", severity: "warning", statusCode: 429, ip: request.ip, userAgent: request.userAgent, path: "/login", message: `demo ${parsed.data.persona}` });
    return fail("RATE_LIMITED", { message: throttledMessage(verdict.retryAfterSeconds), retryAfterSeconds: verdict.retryAfterSeconds });
  }

  const outcome = await deps.session.signInWithPassword(email, deps.demo.passwordFor(email), { sessionOnly: true });
  if (outcome === "throttled") return fail("RATE_LIMITED", { message: throttledMessage(60), retryAfterSeconds: 60 });
  if (outcome === "invalid") {
    await deps.events.record({ kind: "auth.login_failed", severity: "info", statusCode: 401, ip: request.ip, userAgent: request.userAgent, path: "/login", message: `demo ${parsed.data.persona}`, metadata: { via: "demo" } });
    return fail("UNAVAILABLE", { message: DEMO_LOGIN_FAILED });
  }
  return ok({ redirectTo: "/escolher-perfil" });
}
