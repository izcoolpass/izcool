import { formatWait, RATE_LIMITS, type RateCheck } from "@/modules/security";
import { fail, ok, type Result } from "@/shared/kernel/result";
import type { PartnerActor, PartnerOwner, PartnersDeps, SchoolCoordinator, SchoolPartnersActor } from "./ports";

const OWNER_ONLY = "Só o responsável pela loja altera estes dados.";
const COORDINATION_ONLY = "Só a coordenação da escola convida e gerencia lojas parceiras.";

type Budget = Pick<PartnersDeps, "limiter" | "events">;

/** `null` while inside the budget; otherwise the RATE_LIMITED answer, after recording the event. */
export async function overBudget(
  deps: Budget,
  kind: string,
  checks: readonly RateCheck[],
  who: { accountId: string; requestIp: string | null; schoolId?: string; partnerId?: string },
): Promise<Result<never> | null> {
  const verdict = await deps.limiter.hit(checks);
  if (verdict.allowed) return null;
  await deps.events.record({
    kind: `rate_limit.${kind}`, severity: "warning", statusCode: 429, actorAccountId: who.accountId, ip: who.requestIp,
    ...(who.schoolId ? { schoolId: who.schoolId } : {}),
    ...(who.partnerId ? { partnerId: who.partnerId } : {}),
  });
  return fail("RATE_LIMITED", {
    message: `Muitas alterações seguidas. Aguarde ${formatWait(verdict.retryAfterSeconds)} e tente de novo.`,
    retryAfterSeconds: verdict.retryAfterSeconds,
  });
}

/** The owner of the active store, inside the write budget. */
export async function ownerOf(deps: Budget, actor: PartnerActor): Promise<Result<PartnerOwner>> {
  if (!actor.partnerId) return fail("FORBIDDEN", { message: OWNER_ONLY });
  const partnerId = actor.partnerId;
  const blocked = await overBudget(deps, "partner_write", [{ rule: RATE_LIMITS.partnerWriteAccount, key: actor.accountId }], { ...actor, partnerId });
  return blocked ?? ok({ ...actor, partnerId });
}

/** The coordinator of the active school, inside the invite budget (account and school). */
export async function coordinatorOf(deps: Budget, actor: SchoolPartnersActor): Promise<Result<SchoolCoordinator>> {
  if (!actor.schoolId || !actor.isCoordinator) return fail("FORBIDDEN", { message: COORDINATION_ONLY });
  const schoolId = actor.schoolId;
  const blocked = await overBudget(
    deps,
    "partner_invite",
    [{ rule: RATE_LIMITS.partnerInviteAccount, key: actor.accountId }, { rule: RATE_LIMITS.partnerInviteSchool, key: schoolId }],
    { ...actor, schoolId },
  );
  return blocked ?? ok({ ...actor, schoolId });
}
