import { formatWait, RATE_LIMITS } from "@/modules/security";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { eraseMemberInput, RETENTION_BATCH, RETENTION_LIST_LIMIT } from "../domain/erasure";
import type { ErasureActor, ErasureDeps, RetentionList } from "./ports";

/** The scheduled retention job (D60): no person behind it, switched on by configuration only. */
export const SYSTEM = "system" as const;

export interface ErasureReport {
  /** Cards erased: the one asked for plus the dependents that went with it. */
  erased: number;
  /** Photo files whose deletion failed after the commit (the rows are already gone). */
  filesPending: number;
  /** Login accounts whose Auth user could not be deleted after the commit (the card rows are already gone). */
  accountsPending: number;
}

export interface RetentionReport extends ErasureReport {
  /** Candidates already gone (erased with their holder) or no longer due when their turn came. */
  skipped: number;
  /** More candidates than one run handles: run it again. */
  remaining: boolean;
}

async function throttle(deps: Pick<ErasureDeps, "limiter" | "events">, actor: ErasureActor): Promise<Result<never> | null> {
  const verdict = await deps.limiter.hit([{ rule: RATE_LIMITS.erasureAccount, key: actor.accountId }]);
  if (verdict.allowed) return null;
  await deps.events.record({ kind: "rate_limit.erasure", severity: "warning", statusCode: 429, actorAccountId: actor.accountId, ip: actor.requestIp });
  return fail("RATE_LIMITED", {
    message: `Muitos apagamentos seguidos. Aguarde ${formatWait(verdict.retryAfterSeconds)} e tente de novo.`,
    retryAfterSeconds: verdict.retryAfterSeconds,
  });
}

/** Deletes the files after the commit. A failure leaves only an ownerless file, counted and reported. */
async function removeFiles(deps: Pick<ErasureDeps, "photoFiles">, paths: readonly string[]): Promise<number> {
  if (paths.length === 0) return 0;
  try {
    await deps.photoFiles.remove(paths);
    return 0;
  } catch {
    return paths.length;
  }
}

/** Deletes the login of whoever is left with no card and no role. A failure is counted, never raised. */
async function removeAccounts(deps: Pick<ErasureDeps, "accounts">, ids: readonly string[]): Promise<number> {
  if (ids.length === 0) return 0;
  try {
    return await deps.accounts.remove(ids);
  } catch {
    return ids.length;
  }
}

/** Cards past their 12 months (D56), for the super admin screen. Never names or CPFs. */
export async function retentionCandidates(deps: Pick<ErasureDeps, "erasures">, actor: ErasureActor): Promise<Result<RetentionList>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  return ok(await deps.erasures.candidates(RETENTION_LIST_LIMIT));
}

/**
 * Erases one card by its code (D57): a data-subject request with its justification, or one card
 * past its retention. One transaction in the database; the photo files go after the commit.
 */
export async function eraseMember(deps: ErasureDeps, actor: ErasureActor, raw: { memberCode: string; reason: string; justification: string }): Promise<Result<ErasureReport>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const limited = await throttle(deps, actor);
  if (limited) return limited;
  const parsed = eraseMemberInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const { memberCode, reason, justification } = parsed.data;

  const outcome = await deps.erasures.erase({ memberCode }, reason, justification, { accountId: actor.accountId, requestIp: actor.requestIp });
  if (outcome === "not_found") {
    return fail("NOT_FOUND", { message: "Nenhum cadastro com este código. Ele pode já ter sido apagado.", fields: { memberCode: ["Nenhum cadastro com este código."] } });
  }
  if (outcome === "not_due") {
    return fail("PRECONDITION_FAILED", { message: "Este cadastro ainda está dentro do prazo de 12 meses depois do fim do vínculo. Para apagar antes, registre o pedido do titular." });
  }
  return ok({ erased: outcome.erased, filesPending: await removeFiles(deps, outcome.photoPaths), accountsPending: await removeAccounts(deps, outcome.accountIds) });
}

/**
 * Erases every card past its retention, oldest first, at most RETENTION_BATCH per run. Each one is
 * its own transaction, so a failure never undoes the ones before it; its files go right after.
 */
export async function runRetention(deps: ErasureDeps, actor: ErasureActor | typeof SYSTEM): Promise<Result<RetentionReport>> {
  if (actor !== SYSTEM) {
    if (!actor.isSuperAdmin) return fail("FORBIDDEN");
    const limited = await throttle(deps, actor);
    if (limited) return limited;
  }
  const by = actor === SYSTEM ? null : { accountId: actor.accountId, requestIp: actor.requestIp };
  const { total, rows } = await deps.erasures.candidates(RETENTION_BATCH);

  const report: RetentionReport = { erased: 0, filesPending: 0, accountsPending: 0, skipped: 0, remaining: total > rows.length };
  for (const candidate of rows) {
    // Sequential on purpose: one use case = one transaction, and the files follow each commit.
    const outcome = await deps.erasures.erase({ memberId: candidate.memberId }, "retention", null, by);
    if (outcome === "not_found" || outcome === "not_due") {
      report.skipped += 1;
      continue;
    }
    report.erased += outcome.erased;
    report.filesPending += await removeFiles(deps, outcome.photoPaths);
    report.accountsPending += await removeAccounts(deps, outcome.accountIds);
  }
  return ok(report);
}
