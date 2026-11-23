import "server-only";
import { sql } from "drizzle-orm";
import { applyGuardianLinksSql, loadGuardianFactsSql, planGuardians } from "@/modules/guardianship";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import type { ImportApplied, ImportGuardianApply, ImportRequestMeta, MembershipActor } from "../application/ports";
import { planImport, withGuardianWork, type LineError, type ValidRow } from "../domain/import-plan";
import { applyPlanSql, loadSnapshotSql, lockSchoolImports } from "./import-sql";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * D135 — the import of a student sheet that names guardians. A session cannot create accounts or
 * guardianships (only the privileged connection can), yet the members must still be written under the
 * staff member's RLS and the whole import must commit or roll back as ONE transaction. So this opens
 * the privileged transaction and, for the member part only, switches to the staff session's role and
 * claims (exactly what `withUserTransaction` sets up) and back with RESET ROLE for the guardian part.
 * Every statement is scoped to the school the use case authorized; the audit author is the staff member.
 */
export async function applyImportWithGuardians(
  schoolId: string,
  meta: ImportRequestMeta,
  rows: readonly ValidRow[],
  errors: readonly LineError[],
  sealed: ReadonlyMap<string, string>,
  actor: MembershipActor,
  guardians: ImportGuardianApply,
): Promise<ImportApplied> {
  if (!UUID.test(actor.accountId)) throw new Error("invalid account id");
  const claims = JSON.stringify({ sub: actor.accountId, role: "authenticated" });
  return withSystemTransaction({ actorAccountId: actor.accountId, requestIp: actor.requestIp ?? undefined, purpose: "member import with guardians" }, async (tx) => {
    const exec = executorOf(tx);
    const asStaff = () => exec.execute(sql`select set_config('role', 'authenticated', true), set_config('request.jwt.claims', ${claims}, true)`);
    const asSystem = () => exec.execute(sql`reset role`);

    await asStaff();
    await lockSchoolImports(exec, schoolId);
    const snapshot = await loadSnapshotSql(exec, schoolId, meta.kind, meta.mode, rows);
    const first = planImport({ kind: meta.kind, mode: meta.mode, updateSuspended: meta.updateSuspended, total: meta.total, rows, errors, snapshot });
    await asSystem();

    const memberIds = [...new Set(first.guardianTargets.flatMap((t) => (t.memberId ? [t.memberId] : [])))];
    const emails = [...new Set(first.guardianTargets.flatMap((t) => t.drafts.map((d) => d.email)))];
    const facts = await loadGuardianFactsSql(exec, schoolId, memberIds, emails);
    const guardianPlan = planGuardians(first.guardianTargets, facts, { demo: guardians.demo });
    const plan = withGuardianWork(first, guardianPlan.links.length);
    if (plan.blocked) return { plan, jobId: null, guardianPlan };

    await asStaff();
    const jobId = await applyPlanSql(exec, schoolId, meta, plan, sealed, actor.accountId);
    await asSystem();

    const newKeys = [...new Set(guardianPlan.links.flatMap((l) => (l.memberId ? [] : [l.targetKey])))];
    const created = newKeys.length === 0 ? [] : await exec.execute<{ id: string; cpf_digest: string }>(sql`
      select id, cpf_digest from app.members
       where school_id = ${schoolId} and cpf_digest in (select jsonb_array_elements_text(${JSON.stringify(newKeys)}::text::jsonb))`);
    const applied = await applyGuardianLinksSql(
      exec, { schoolId, actorAccountId: actor.accountId, jobId }, guardianPlan, new Map(created.map((c) => [c.cpf_digest, c.id])), guardians.accountIds,
    );
    return { plan, jobId, guardianPlan, guardianSkipped: applied.skipped };
  });
}
