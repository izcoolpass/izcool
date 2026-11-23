import { sql, type SQL } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import type { ApproveOutcome, CancelOutcome, ClaimActor, RejectOutcome } from "../application/guardian-request-ports";
import type { ScopedActor } from "../application/ports";
import { checkRequest, type ClaimGuardianInput } from "../domain/guardian-request";
import { firstName, maskEmail, type CardStatus } from "../domain/guardianship";

/**
 * D136 — transaction-scoped steps of the guardian request use cases. They never open a transaction:
 * the caller (privileged store, or the integration test harness) wraps them, so the link, the notice
 * and the audit row commit together. Personal data (names, e-mails, the reason) never goes into the audit.
 */

const json = (value: object) => sql`${JSON.stringify(value)}::text::jsonb`;

type StudentRow = { id: string; school_id: string; full_name: string; kind: "student" | "employee" | "dependent"; status: CardStatus; account_id: string | null; birth_date: string; today: string; school_name: string };

/** The student row, locked, with the school calendar day. `where` narrows by what the caller knows. */
const lockedStudent = (where: SQL) => sql`
  select m.id, m.school_id, m.full_name, m.kind::text as kind, m.status::text as status, m.account_id, m.birth_date::text as birth_date,
         s.name as school_name, (now() at time zone s.time_zone)::date::text as today
    from app.members m join app.schools s on s.id = m.school_id
   where ${where} for update of m`;

/** Live links of the student and whether `accountId` already holds one. */
async function linkFacts(tx: SqlExecutor, memberId: string, accountId: string): Promise<{ liveLinks: number; alreadyGuardian: boolean }> {
  const [row] = await tx.execute<{ live: number; mine: boolean }>(sql`
    select count(*)::int as live, coalesce(bool_or(guardian_account_id = ${accountId}), false) as mine
      from app.guardianships where member_id = ${memberId} and status in ('invited', 'active')`);
  return { liveLinks: row?.live ?? 0, alreadyGuardian: row?.mine ?? false };
}

/**
 * The request of an account. The match is by card code AND birth date; anything that does not hold
 * (no match, not a student, card closed, 18 or older, own card, already a guardian, no room, a request
 * already waiting) creates nothing and says nothing: the use case answers the same either way.
 */
export async function submitGuardianRequestSql(tx: SqlExecutor, actor: ClaimActor, input: ClaimGuardianInput): Promise<void> {
  const [student] = await tx.execute<StudentRow>(lockedStudent(sql`m.member_code = ${input.code} and m.birth_date = ${input.birthDate}::date`));
  if (!student) return;
  const [account] = await tx.execute<{ full_name: string; email: string }>(sql`select full_name, email::text as email from app.accounts where id = ${actor.accountId} and status = 'active'`);
  if (!account) return;
  const links = await linkFacts(tx, student.id, actor.accountId);
  const verdict = checkRequest({
    kind: student.kind, cardStatus: student.status, birthDate: student.birth_date, today: student.today, isOwnCard: student.account_id === actor.accountId, ...links,
  });
  if (verdict !== "ok") return;
  const created = await tx.execute<{ id: string }>(sql`
    insert into app.guardian_requests (school_id, member_id, requester_account_id, requester_name, requester_email_masked, relationship)
    values (${student.school_id}, ${student.id}, ${actor.accountId}, ${account.full_name}, ${maskEmail(account.email)}, ${input.relationship})
    on conflict (member_id, requester_account_id) where status = 'pending' do nothing
    returning id`);
  const request = created[0];
  if (!request) return;
  // The requester is outside the student's school, and write_audit refuses a school outside the caller's
  // scope: the school goes in the payload instead of the column.
  await tx.execute(sql`select app.write_audit('guardian_request.created', 'guardian_request', ${request.id}::uuid, null, null, null,
    ${json({ school_id: student.school_id, member_id: student.id, relationship: input.relationship })}, null)`);
}

export async function cancelGuardianRequestSql(tx: SqlExecutor, actor: ClaimActor, requestId: string): Promise<CancelOutcome> {
  const [row] = await tx.execute<{ id: string; school_id: string; member_id: string; relationship: string }>(sql`
    update app.guardian_requests set status = 'cancelled', decided_at = now()
     where id = ${requestId} and requester_account_id = ${actor.accountId} and status = 'pending'
    returning id, school_id, member_id, relationship`);
  if (!row) return "not_found";
  await tx.execute(sql`select app.write_audit('guardian_request.cancelled', 'guardian_request', ${row.id}::uuid, null, null, null,
    ${json({ school_id: row.school_id, member_id: row.member_id, relationship: row.relationship })}, null)`);
  return "ok";
}

type RequestRow = { id: string; member_id: string; requester_account_id: string; requester_name: string; relationship: string; status: string; own: boolean };

/**
 * The request of THIS school, locked. The student is locked first (same order as the submit and the
 * guardianship trigger), so approvals and new links of one student never wait on each other in a cycle.
 */
async function lockRequest(tx: SqlExecutor, schoolId: string, requestId: string): Promise<{ request: RequestRow; student: StudentRow | null } | "not_found"> {
  const [peek] = await tx.execute<{ member_id: string }>(sql`select member_id from app.guardian_requests where id = ${requestId} and school_id = ${schoolId}`);
  if (!peek) return "not_found";
  const [student] = await tx.execute<StudentRow>(lockedStudent(sql`m.id = ${peek.member_id} and m.school_id = ${schoolId}`));
  const [request] = await tx.execute<RequestRow>(sql`
    select r.id, r.member_id, r.requester_account_id, r.requester_name, r.relationship, r.status,
           (r.requester_account_id = (select auth.uid()) or r.member_id in (select app.my_household_member_ids())) as own
      from app.guardian_requests r where r.id = ${requestId} and r.school_id = ${schoolId} for update of r`);
  return request ? { request, student: student ?? null } : "not_found";
}

/** A notice to the requester's CURRENT address (read at decision time); the child is named by first name only. */
async function queueNotice(tx: SqlExecutor, kind: "guardian_request_approved" | "guardian_request_rejected", requestId: string, accountId: string, child: string, school: string, reason: string | null) {
  await tx.execute(sql`insert into app.outbox (topic, payload, dedupe_key)
    select 'email.notice',
           jsonb_build_object('kind', ${kind}::text, 'to', a.email::text,
             'data', jsonb_build_object('childFirstName', ${child}::text, 'schoolName', ${school}::text, 'reason', ${reason ?? ""}::text)),
           ${`${kind}:${requestId}`}
      from app.accounts a where a.id = ${accountId}`);
}

export async function approveGuardianRequestSql(tx: SqlExecutor, actor: ScopedActor, requestId: string): Promise<ApproveOutcome> {
  const locked = await lockRequest(tx, actor.schoolId, requestId);
  if (locked === "not_found") return "not_found";
  const { request, student } = locked;
  if (request.status !== "pending") return "already_decided";
  if (request.own) return "own_household";
  if (!student) return "not_found";
  const [requester] = await tx.execute(sql`select 1 from app.accounts where id = ${request.requester_account_id} and status = 'active'`);
  if (!requester) return "requester_unavailable";

  const links = await linkFacts(tx, student.id, request.requester_account_id);
  const verdict = checkRequest({
    kind: student.kind, cardStatus: student.status, birthDate: student.birth_date, today: student.today, isOwnCard: student.account_id === request.requester_account_id, ...links,
  });
  if (verdict !== "ok") return verdict;

  const [link] = await tx.execute<{ id: string }>(sql`
    insert into app.guardianships (school_id, member_id, guardian_account_id, guardian_name, relationship, status, created_by, activated_at)
    values (${actor.schoolId}, ${student.id}, ${request.requester_account_id}, ${request.requester_name}, ${request.relationship}, 'active', ${actor.accountId}, now())
    returning id`);
  if (!link) throw new Error("guardianship not created");
  await tx.execute(sql`update app.guardian_requests set status = 'approved', decided_by = ${actor.accountId}, decided_at = now() where id = ${request.id}`);

  const facts = { member_id: student.id, relationship: request.relationship };
  await tx.execute(sql`select app.write_audit('guardianship.created', 'guardianship', ${link.id}::uuid, ${actor.schoolId}::uuid, null, null, ${json({ ...facts, status: "active" })}, null)`);
  await tx.execute(sql`select app.write_audit('guardianship.activated', 'guardianship', ${link.id}::uuid, ${actor.schoolId}::uuid, null, null, ${json(facts)}, null)`);
  await tx.execute(sql`select app.write_audit('guardian_request.approved', 'guardian_request', ${request.id}::uuid, ${actor.schoolId}::uuid, null, null,
    ${json({ ...facts, guardianship_id: link.id })}, null)`);
  await queueNotice(tx, "guardian_request_approved", request.id, request.requester_account_id, firstName(student.full_name), student.school_name, null);
  return "ok";
}

export async function rejectGuardianRequestSql(tx: SqlExecutor, actor: ScopedActor, requestId: string, reason: string): Promise<RejectOutcome> {
  const locked = await lockRequest(tx, actor.schoolId, requestId);
  if (locked === "not_found") return "not_found";
  const { request, student } = locked;
  if (request.status !== "pending") return "already_decided";
  if (request.own) return "own_household";
  if (!student) return "not_found";
  await tx.execute(sql`update app.guardian_requests set status = 'rejected', decided_by = ${actor.accountId}, decided_at = now(), decision_reason = ${reason} where id = ${request.id}`);
  await tx.execute(sql`select app.write_audit('guardian_request.rejected', 'guardian_request', ${request.id}::uuid, ${actor.schoolId}::uuid, null, null,
    ${json({ member_id: student.id, relationship: request.relationship })}, null)`);
  await queueNotice(tx, "guardian_request_rejected", request.id, request.requester_account_id, firstName(student.full_name), student.school_name, reason);
  return "ok";
}
