import { sql } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import type { MemberCorrection, ReviewOutcome } from "../application/ports";
import type { ChangeField, ReviewStatus } from "../domain/change-request";

/**
 * Correction requests (US3.4) inside the caller's transaction, as the caller's own session: the
 * member inserts only for their own card (RLS), staff decide only in managed schools (RLS), and the
 * explicit `school_id` filters are the application-level ownership check on top (IDOR guard).
 * The trigger `change_requests_review` stamps who decided and when.
 */

export async function insertChangeRequestSql(tx: SqlExecutor, self: { accountId: string; memberId: string; schoolId: string }, field: ChangeField, sealedValue: string): Promise<void> {
  await tx.execute(sql`insert into app.change_requests (school_id, member_id, requester_account_id, field, requested_value_ciphertext)
    values (${self.schoolId}, ${self.memberId}, ${self.accountId}, ${field}::app.change_field, ${sealedValue})`);
}

type Locked = { member_id: string; field: ChangeField; requested_value_ciphertext: string; status: ReviewStatus; own: boolean };

async function lockRequest(tx: SqlExecutor, schoolId: string, requestId: string): Promise<Locked | "not_found" | "already_decided" | "own_card"> {
  const [row] = await tx.execute<Locked>(sql`
    select member_id, field, requested_value_ciphertext, status, member_id in (select app.my_household_member_ids()) as own
      from app.change_requests
     where id = ${requestId} and school_id = ${schoolId} for update`);
  if (!row) return "not_found";
  if (row.status !== "pending") return "already_decided";
  // Nobody decides a correction of their own card (D99), as nobody moderates their own photo (D89).
  return row.own ? "own_card" : row;
}

async function auditDecision(tx: SqlExecutor, schoolId: string, requestId: string, request: Locked, status: "approved" | "rejected", reason: string | null) {
  // No PII in the audit: which field, never the old or new value.
  await tx.execute(sql`select app.write_audit('member.change_request', 'member', ${request.member_id}::uuid, ${schoolId}::uuid, null, null,
    ${JSON.stringify({ request_id: requestId, field: request.field, status })}::text::jsonb, ${reason})`);
}

function applyCorrection(change: MemberCorrection, memberId: string, schoolId: string) {
  const where = sql`where id = ${memberId} and school_id = ${schoolId} returning id`;
  if (change.field === "cpf") return sql`update app.members set cpf_digest = ${change.cpfDigest}, cpf_ciphertext = ${change.cpfSealed} ${where}`;
  if (change.field === "birth_date") return sql`update app.members set birth_date = ${change.birthDate}::date ${where}`;
  return sql`update app.members set full_name = ${change.fullName} ${where}`;
}

/** Lock → apply the correction to the card → decide → audit. A CPF already used in the school raises 23505. */
export async function approveChangeRequestSql(
  tx: SqlExecutor,
  schoolId: string,
  requestId: string,
  correction: (field: ChangeField, sealedValue: string) => MemberCorrection,
): Promise<Exclude<ReviewOutcome, "cpf_taken">> {
  const request = await lockRequest(tx, schoolId, requestId);
  if (typeof request === "string") return request;
  const change = correction(request.field, request.requested_value_ciphertext);
  const updated = await tx.execute(applyCorrection(change, request.member_id, schoolId));
  if (updated.length === 0) return "not_found";
  await tx.execute(sql`update app.change_requests set status = 'approved' where id = ${requestId} and school_id = ${schoolId}`);
  await auditDecision(tx, schoolId, requestId, request, "approved", null);
  return "ok";
}

/** The sealed requested CPF of a pending CPF correction of this school, audited in the same transaction. */
export async function revealRequestedCpfSql(tx: SqlExecutor, schoolId: string, requestId: string): Promise<string | null> {
  const [row] = await tx.execute<{ member_id: string; requested_value_ciphertext: string }>(sql`
    select member_id, requested_value_ciphertext from app.change_requests
     where id = ${requestId} and school_id = ${schoolId} and field = 'cpf' and status = 'pending'`);
  if (!row) return null;
  await tx.execute(sql`select app.write_audit('member.change_request_cpf_reveal', 'member', ${row.member_id}::uuid, ${schoolId}::uuid, null, null,
    ${JSON.stringify({ request_id: requestId })}::text::jsonb, null)`);
  return row.requested_value_ciphertext;
}

export async function rejectChangeRequestSql(tx: SqlExecutor, schoolId: string, requestId: string, reason: string): Promise<Exclude<ReviewOutcome, "cpf_taken">> {
  const request = await lockRequest(tx, schoolId, requestId);
  if (typeof request === "string") return request;
  await tx.execute(sql`update app.change_requests set status = 'rejected', reason = ${reason} where id = ${requestId} and school_id = ${schoolId}`);
  await auditDecision(tx, schoolId, requestId, request, "rejected", reason);
  return "ok";
}
