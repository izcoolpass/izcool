import { sql } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import type { ErasureReason } from "../domain/erasure";
import type { EraseOutcome, ErasureTarget, RetentionCandidate, RetentionList } from "../application/ports";
import { pgErrorOf } from "./member-sql";

/**
 * Retention and erasure statements (migration 0026). Only the privileged connection may execute
 * these functions; the caller's transaction is the one transaction of the use case.
 */

/** Cards past their retention, oldest first, with the full count. Never the name or the CPF. */
export async function retentionCandidatesSql(tx: SqlExecutor, limit: number): Promise<RetentionList> {
  const rows = await tx.execute<Omit<RetentionCandidate, "closedAt"> & { closedAt: string; total: number }>(sql`
    select c.member_id as "memberId", c.school_name as "schoolName", c.member_code as "memberCode",
           c.kind::text as kind, c.status::text as status, to_json(c.closed_at) #>> '{}' as "closedAt",
           (count(*) over ())::int as total
      from app_private.retention_candidates() c
     order by c.closed_at, c.member_id
     limit ${limit}`);
  return { total: rows[0]?.total ?? 0, rows: rows.map(({ total: _total, ...row }) => row) };
}

/**
 * `app_private.erase_member` for one card, by id or by code (resolved inside the same statement).
 * Raises P0001 with a hint when refused; `erasureRefusal` maps the ones the use case answers.
 */
export async function eraseMemberSql(tx: SqlExecutor, target: ErasureTarget, reason: ErasureReason, justification: string | null, actorId: string | null): Promise<Exclude<EraseOutcome, string>> {
  const member = "memberId" in target ? sql`${target.memberId}::uuid` : sql`(select id from app.members where member_code = ${target.memberCode})`;
  const [row] = await tx.execute<{ result: { erased: number; photo_paths: string[]; account_ids: string[] } }>(sql`
    select app_private.erase_member(${member}, ${reason}::app.erasure_reason, ${actorId}::uuid, ${justification}::text) as result`);
  if (!row) throw new Error("erase_member returned no row");
  return { erased: row.result.erased, photoPaths: row.result.photo_paths, accountIds: row.result.account_ids };
}

/** The refusals the use case turns into an answer; anything else is a real failure. */
export function erasureRefusal(error: unknown): "not_found" | "not_due" | null {
  const e = pgErrorOf(error);
  if (e.code !== "P0001") return null;
  if (e.hint === "member_not_found") return "not_found";
  if (e.hint === "retention_not_due") return "not_due";
  return null;
}
