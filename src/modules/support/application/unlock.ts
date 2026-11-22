import { z } from "zod";
import { accountIpKey, normaliseIp, subjectTag } from "@/modules/identity";
import { RATE_LIMITS } from "@/modules/security";
import { canonicalEmail } from "@/shared/domain/email";
import { ok, type Result } from "@/shared/kernel/result";
import { reasonSchema } from "../domain/support";
import { openAction, recordSupportEvent } from "./guard";
import type { SupportActor, SupportDeps, UnlockPlan, UnlockReport } from "./ports";

const unlockInput = z.object({ accountId: z.uuid(), reason: reasonSchema });

/**
 * D117 — clears what keeps this person out after too many tries: the login buckets (per account, and
 * per account + each IP that failed in the last day), the recovery, password-change and e-mail-change
 * buckets, and, for a store owner, the counter PIN budget and the attendants' failed-PIN locks.
 * The counter's anti-scan block (misses in the attempts log) is evidence and is not erased: it ends
 * by itself within the hour.
 */
export async function unlockAttempts(deps: SupportDeps, actor: SupportActor, raw: Record<string, unknown>): Promise<Result<UnlockReport>> {
  const opened = await openAction(deps, actor, unlockInput, raw);
  if (!opened.success) return opened;
  const { input, target } = opened.data;

  const account = canonicalEmail(target.email);
  const [ips, partnerIds] = await Promise.all([deps.store.recentLoginIps(subjectTag(deps, account)), deps.store.partnerIdsOf(target.id)]);
  const keys: UnlockPlan["keys"] = [
    { bucket: RATE_LIMITS.loginAccount.bucket, key: account },
    ...[null, ...new Set(ips.map(normaliseIp))].map((ip) => ({ bucket: RATE_LIMITS.loginAccountIp.bucket, key: accountIpKey(account, ip) })),
    { bucket: RATE_LIMITS.recoveryAccount.bucket, key: account },
    { bucket: RATE_LIMITS.passwordChangeAccount.bucket, key: target.id },
    { bucket: RATE_LIMITS.emailChangeAccount.bucket, key: target.id },
    { bucket: RATE_LIMITS.emailChangeAccountDaily.bucket, key: target.id },
    { bucket: RATE_LIMITS.counterPinAccount.bucket, key: target.id },
    ...partnerIds.map((id) => ({ bucket: RATE_LIMITS.counterPinPartner.bucket, key: id })),
  ];

  const report = await deps.store.unlockAttempts(target.id, { keys, partnerIds }, input.reason, actor);
  await recordSupportEvent(deps, actor, "unlock_attempts", target.id, { linhas: report.limitRows, atendentes: report.attendantsReset });
  return ok(report);
}
