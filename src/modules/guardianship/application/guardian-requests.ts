import { formatWait, RATE_LIMITS } from "@/modules/security";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { cancelGuardianRequestInput, CLAIM_SENT_MESSAGE, claimGuardianInput, decideGuardianRequestInput, VERDICT_MESSAGE } from "../domain/guardian-request";
import type { ClaimActor, GuardianRequestDeps, OwnGuardianRequest } from "./guardian-request-ports";
import type { GuardianActor } from "./ports";

const STAFF_ONLY = "Só a equipe da escola decide os pedidos de responsável.";
const GONE = "Este pedido não está mais aguardando.";
const OWN_HOUSEHOLD = "Você não decide pedidos que envolvem a sua própria família. Peça a outra pessoa da escola.";

function throttled(retryAfterSeconds: number): Result<never> {
  return fail("RATE_LIMITED", { message: `Muitas tentativas seguidas. Aguarde ${formatWait(retryAfterSeconds)} e tente de novo.`, retryAfterSeconds });
}

/**
 * D136 — a signed-in account says "I am the guardian of this student". The answer is ALWAYS the same
 * success, whether or not the code and the birth date matched: a miss creates nothing but still spends
 * the budget (5 an hour, 10 a day per account), so the form is no oracle. Hitting the daily ceiling is
 * a security event. Only well-formed attempts count: a typo in the format reveals nothing.
 */
export async function claimGuardian(deps: GuardianRequestDeps, actor: ClaimActor, raw: Record<string, string>): Promise<Result<{ message: string }>> {
  const parsed = claimGuardianInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);

  const day = await deps.limiter.hit([{ rule: RATE_LIMITS.guardianClaimDay, key: actor.accountId }], { failClosed: true });
  const hour = await deps.limiter.hit([{ rule: RATE_LIMITS.guardianClaimHour, key: actor.accountId }], { failClosed: true });
  if (!day.allowed || !hour.allowed) {
    const event = { severity: "warning", statusCode: 429, actorAccountId: actor.accountId, ip: actor.requestIp, path: "/conta" } as const;
    await deps.events.record({ ...event, kind: "rate_limit.guardian_claim" });
    if (!day.allowed && !day.unavailable) await deps.events.record({ ...event, kind: "guardian_claim.daily_limit" });
    return throttled(Math.max(day.allowed ? 0 : day.retryAfterSeconds, hour.allowed ? 0 : hour.retryAfterSeconds));
  }

  await deps.store.submit(actor, parsed.data);
  return ok({ message: CLAIM_SENT_MESSAGE });
}

/** The account's own requests of the last 90 days. */
export function ownGuardianRequests(deps: GuardianRequestDeps, accountId: string): Promise<OwnGuardianRequest[]> {
  return deps.store.listOwn(accountId);
}

/** The requester withdraws a request still waiting. Only the account that made it can. */
export async function cancelGuardianRequest(deps: GuardianRequestDeps, actor: ClaimActor, raw: Record<string, string>): Promise<Result<{ cancelled: true }>> {
  const parsed = cancelGuardianRequestInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const verdict = await deps.limiter.hit([{ rule: RATE_LIMITS.guardianRequestCancelAccount, key: actor.accountId }]);
  if (!verdict.allowed) return throttled(verdict.retryAfterSeconds);
  const outcome = await deps.store.cancel(actor, parsed.data.requestId);
  if (outcome === "not_found") return fail("NOT_FOUND", { message: GONE });
  return ok({ cancelled: true });
}

/**
 * The school decides a pending request of ITS school. Approving re-checks every rule under lock and
 * creates the active link; refusing needs a reason the requester reads. Nobody decides a request in
 * which they are the requester or the student is in their own household (D99).
 */
export async function decideGuardianRequest(deps: GuardianRequestDeps, actor: GuardianActor, raw: Record<string, string>): Promise<Result<{ decision: "approve" | "reject" }>> {
  if (!actor.schoolId) return fail("FORBIDDEN", { message: STAFF_ONLY });
  const scoped = { ...actor, schoolId: actor.schoolId };
  const parsed = decideGuardianRequestInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const input = parsed.data;

  const verdict = await deps.limiter.hit([
    { rule: RATE_LIMITS.guardianWriteAccount, key: actor.accountId },
    { rule: RATE_LIMITS.guardianWriteSchool, key: scoped.schoolId },
  ]);
  if (!verdict.allowed) {
    await deps.events.record({ kind: "rate_limit.guardian_write", severity: "warning", statusCode: 429, actorAccountId: actor.accountId, schoolId: scoped.schoolId, ip: actor.requestIp });
    return throttled(verdict.retryAfterSeconds);
  }

  const outcome = input.decision === "approve" ? await deps.store.approve(scoped, input.requestId) : await deps.store.reject(scoped, input.requestId, input.reason);
  switch (outcome) {
    case "ok":
      deps.outbox.deliverSoon();
      return ok({ decision: input.decision });
    case "not_found":
    case "already_decided":
      return fail(outcome === "not_found" ? "NOT_FOUND" : "CONFLICT", { message: GONE });
    case "own_household":
      return fail("FORBIDDEN", { message: OWN_HOUSEHOLD });
    case "requester_unavailable":
      return fail("PRECONDITION_FAILED", { message: "A conta de quem pediu não está ativa. Recuse o pedido explicando o motivo." });
    default:
      return fail("PRECONDITION_FAILED", { message: VERDICT_MESSAGE[outcome] });
  }
}
