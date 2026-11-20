import { formatWait, type RateRule } from "@/modules/security";
import { fail, type Result } from "@/shared/kernel/result";
import type { MembershipActor, MembershipDeps } from "./ports";

/**
 * Counts one hit on an account rule and a school rule. Returns the RATE_LIMITED result (and records
 * a security event) when either is exhausted, or null to go on.
 */
export async function throttle(
  deps: Pick<MembershipDeps, "limiter" | "events">,
  actor: MembershipActor & { schoolId: string },
  rules: { account: RateRule; school: RateRule },
  event: string,
  options: { failClosed?: boolean } = {},
): Promise<Result<never> | null> {
  const verdict = await deps.limiter.hit(
    [
      { rule: rules.account, key: actor.accountId },
      { rule: rules.school, key: actor.schoolId },
    ],
    options,
  );
  if (verdict.allowed) return null;
  await deps.events.record({
    kind: `rate_limit.${event}`, severity: "warning", statusCode: 429, actorAccountId: actor.accountId, schoolId: actor.schoolId, ip: actor.requestIp,
  });
  return fail("RATE_LIMITED", {
    message: `Muitas operações seguidas. Por segurança, aguarde ${formatWait(verdict.retryAfterSeconds)} e tente de novo.`,
    retryAfterSeconds: verdict.retryAfterSeconds,
  });
}
