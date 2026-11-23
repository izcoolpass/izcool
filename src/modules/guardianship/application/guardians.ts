import { formatWait, RATE_LIMITS } from "@/modules/security";
import { DEMO_EMAIL_ONLY, isDemoEmail } from "@/shared/domain/demo";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { addGuardianInput, planLink, resendGuardianInput, revokeGuardianInput } from "../domain/guardianship";
import type { GuardianActor, GuardianshipDeps, ScopedActor } from "./ports";

const STAFF_ONLY = "Só a equipe da escola gerencia os responsáveis.";
const REFUSED = "Não foi possível adicionar este e-mail como responsável. Use outro endereço.";

/** The school staff of the active profile, inside the write budget (account and school). */
async function staffOf(deps: GuardianshipDeps, actor: GuardianActor, event: string): Promise<Result<ScopedActor>> {
  if (!actor.schoolId) return fail("FORBIDDEN", { message: STAFF_ONLY });
  const scoped = { ...actor, schoolId: actor.schoolId };
  const verdict = await deps.limiter.hit([
    { rule: RATE_LIMITS.guardianWriteAccount, key: actor.accountId },
    { rule: RATE_LIMITS.guardianWriteSchool, key: scoped.schoolId },
  ]);
  if (verdict.allowed) return ok(scoped);
  await deps.events.record({
    kind: `rate_limit.${event}`, severity: "warning", statusCode: 429, actorAccountId: actor.accountId, schoolId: scoped.schoolId, ip: actor.requestIp,
  });
  return fail("RATE_LIMITED", {
    message: `Muitas operações seguidas. Aguarde ${formatWait(verdict.retryAfterSeconds)} e tente de novo.`,
    retryAfterSeconds: verdict.retryAfterSeconds,
  });
}

/**
 * D134 — the school links a responsável to ONE of its students. A live account with that e-mail (D114
 * canonical comparison) is linked as ACTIVE at once and told by e-mail; otherwise the account is
 * created and an invite is queued (the link never shows on screen, D71). The student must belong to
 * the actor school, be under 18 and have room (at most 2 live links).
 */
export async function addGuardian(deps: GuardianshipDeps, actor: GuardianActor, raw: Record<string, string>): Promise<Result<{ status: "active" | "invited" }>> {
  const who = await staffOf(deps, actor, "guardian_write");
  if (!who.success) return who;
  const parsed = addGuardianInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const input = parsed.data;
  if (deps.demo && !isDemoEmail(input.email)) return fail("VALIDATION_FAILED", { message: DEMO_EMAIL_ONLY, fields: { email: [DEMO_EMAIL_ONLY] } });

  const known = await deps.store.accountByEmail(input.email);
  const plan = planLink(known);
  if (plan.kind === "refuse") return fail("VALIDATION_FAILED", { message: REFUSED, fields: { email: [REFUSED] } });

  const accountId = plan.kind === "invite_new" ? await deps.authUsers.ensureUser(input.email, input.fullName) : plan.accountId;
  if (!accountId) return fail("UNAVAILABLE", { message: "Não foi possível preparar o acesso agora. Tente de novo em instantes." });

  const outcome = await deps.store.add(who.data, input, plan, plan.kind === "invite_new" ? accountId : null);
  switch (outcome.kind) {
    case "member_not_found":
      return fail("NOT_FOUND", { message: "Aluno não encontrado nesta escola." });
    case "adult":
      return fail("PRECONDITION_FAILED", { message: "O aluno já tem 18 anos. Responsável só vale para menores de idade." });
    case "limit":
      return fail("PRECONDITION_FAILED", { message: "Este aluno já tem 2 responsáveis. Remova um antes de adicionar outro." });
    case "duplicate":
      return fail("CONFLICT", { message: "Esta pessoa já é responsável por este aluno.", fields: { email: ["Esta pessoa já é responsável por este aluno."] } });
    case "own_account":
      return fail("VALIDATION_FAILED", { message: REFUSED, fields: { email: [REFUSED] } });
    case "created":
      deps.outbox.deliverSoon();
      return ok({ status: outcome.status });
  }
}

/** D134 — the school ends a link; the reason is mandatory and stays in the audit. Access stops at once. */
export async function revokeGuardian(deps: GuardianshipDeps, actor: GuardianActor, raw: Record<string, string>): Promise<Result<{ revoked: true }>> {
  const who = await staffOf(deps, actor, "guardian_write");
  if (!who.success) return who;
  const parsed = revokeGuardianInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.revoke(who.data, parsed.data.guardianshipId, parsed.data.reason);
  if (outcome === "not_found") return fail("NOT_FOUND", { message: "Este responsável não está mais vinculado ao aluno." });
  return ok({ revoked: true });
}

/** D134 — resends the invite of a link still waiting: the pending invite is cancelled and a new one queued (D113/D114). */
export async function resendGuardianInvite(deps: GuardianshipDeps, actor: GuardianActor, raw: Record<string, string>): Promise<Result<{ queued: true }>> {
  const who = await staffOf(deps, actor, "guardian_write");
  if (!who.success) return who;
  const parsed = resendGuardianInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.resend(who.data, parsed.data.guardianshipId);
  if (outcome === "not_found") return fail("NOT_FOUND", { message: "Este responsável não está mais vinculado ao aluno." });
  if (outcome === "not_invited") return fail("PRECONDITION_FAILED", { message: "Este responsável já ativou o acesso." });
  deps.outbox.deliverSoon();
  return ok({ queued: true });
}
