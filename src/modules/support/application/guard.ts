import type { z } from "zod";
import { formatWait, RATE_LIMITS } from "@/modules/security";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import type { SupportActor, SupportDeps, SupportTarget } from "./ports";

export const SUPPORT_FIELD_PASSWORD = "adminPassword";

/**
 * The common front of every support action (D117), in this order: super admin only, zod input,
 * the admin's hourly budget, then the target account. Nothing is changed here.
 */
export async function openAction<T extends { accountId: string }>(
  deps: SupportDeps,
  actor: SupportActor,
  schema: z.ZodType<T>,
  raw: unknown,
): Promise<Result<{ input: T; target: SupportTarget }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const verdict = await deps.limiter.hit([{ rule: RATE_LIMITS.supportActionAdmin, key: actor.accountId }]);
  if (!verdict.allowed) {
    return fail("RATE_LIMITED", {
      message: `Você chegou ao limite de ações de suporte por hora. Aguarde ${formatWait(verdict.retryAfterSeconds)} e tente de novo.`,
      retryAfterSeconds: verdict.retryAfterSeconds,
    });
  }
  const target = await deps.store.target(parsed.data.accountId);
  if (!target) return fail("NOT_FOUND", { message: "Não encontramos esta conta." });
  return ok({ input: parsed.data, target });
}

/**
 * The admin's own password, re-checked on a throwaway session. Every check spends a budget (5 per
 * 15 minutes, fails closed) BEFORE Auth is asked, so a stolen admin session cannot guess the password.
 * A wrong one is a security event; the third wrong one inside the window is `critical` (an alert, D118).
 */
export async function confirmAdmin(deps: SupportDeps, actor: SupportActor, password: string, action: string): Promise<Result<null>> {
  const budget = await deps.limiter.hit([{ rule: RATE_LIMITS.supportReauthAdmin, key: actor.accountId }], { failClosed: true });
  if (!budget.allowed) {
    return fail("RATE_LIMITED", {
      message: `Muitas tentativas de senha. Aguarde ${formatWait(budget.retryAfterSeconds)} e tente de novo.`,
      retryAfterSeconds: budget.retryAfterSeconds,
    });
  }
  const outcome = await deps.auth.confirmPassword(actor.email, password);
  if (outcome === "ok") return ok(null);
  if (outcome === "rate_limited") return fail("RATE_LIMITED", { message: "Muitas tentativas seguidas. Aguarde um minuto e tente de novo.", retryAfterSeconds: 60 });
  const misses = await deps.limiter.hit([{ rule: RATE_LIMITS.supportReauthMissAdmin, key: actor.accountId }]);
  await deps.events.record({
    kind: "support.reauth_failed",
    severity: misses.allowed ? "warning" : "critical",
    actorAccountId: actor.accountId,
    ip: actor.requestIp,
    metadata: { acao: action },
  });
  return fail("VALIDATION_FAILED", { fields: { [SUPPORT_FIELD_PASSWORD]: ["Senha incorreta."] } });
}

/** `support.<action>` security event, written after the change committed. Codes and ids only, never an address. */
export async function recordSupportEvent(deps: SupportDeps, actor: SupportActor, action: string, accountId: string, extra: Record<string, string | number | boolean | null> = {}): Promise<void> {
  await deps.events.record({
    kind: `support.${action}`,
    severity: "warning",
    actorAccountId: actor.accountId,
    ip: actor.requestIp,
    metadata: { conta: accountId, ...extra },
  });
}
