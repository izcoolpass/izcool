import "server-only";
import { sql } from "drizzle-orm";
import { maskCpf } from "@/shared/domain/cpf";
import { withUserTransaction, type SessionIdentity } from "@/shared/infrastructure/db/session";
import { log } from "@/shared/infrastructure/logger";
import type { ChangeField, ReviewStatus } from "../domain/change-request";
import type { RegistrableKind } from "../domain/member";
import { maskedCpfOf, requestedValueSealer } from "./cpf-crypto";

/** Read side of correction requests and activation codes, as the viewer's session (RLS) and filtered by school. */

export interface PendingChangeRequest {
  id: string;
  memberId: string;
  memberKind: RegistrableKind | "dependent";
  fullName: string;
  memberCode: string;
  field: ChangeField;
  /** A CPF is always masked on screen, on both sides of the comparison. */
  current: string;
  requested: string;
  createdAt: string;
  /** D134: the responsável who asked (their name as the school registered it), or null when the member asked. */
  guardianName: string | null;
}

export interface OwnChangeRequest {
  id: string;
  field: ChangeField;
  requested: string;
  status: ReviewStatus;
  reason: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

const day = (iso: string) => iso.split("-").reverse().join("/");

/** The requested value as it may be shown: a name as typed, a CPF masked, a birth date as dd/mm/aaaa. Unreadable ⇒ a neutral dash. */
function shownValue(field: ChangeField, sealed: string): string {
  try {
    const value = requestedValueSealer.open(sealed);
    return field === "cpf" ? maskCpf(value) : field === "birth_date" ? day(value) : value;
  } catch (error) {
    log.warn("change request value did not decrypt", { reason: error instanceof Error ? error.message : "unknown" });
    return "—";
  }
}

export async function pendingChangeRequests(viewer: SessionIdentity, schoolId: string): Promise<PendingChangeRequest[]> {
  const rows = await withUserTransaction(viewer, (tx) =>
    tx.execute<{
      id: string; member_id: string; kind: PendingChangeRequest["memberKind"]; full_name: string; member_code: string;
      cpf_ciphertext: string; birth_date: string; field: ChangeField; requested_value_ciphertext: string; created_at: string; guardian_name: string | null;
    }>(sql`
      select r.id, r.member_id, m.kind, m.full_name, m.member_code, m.cpf_ciphertext, m.birth_date::text as birth_date, r.field, r.requested_value_ciphertext,
             r.created_at::text as created_at,
             (select g.guardian_name from app.guardianships g
               where g.member_id = r.member_id and g.guardian_account_id = r.requester_account_id
               order by g.created_at desc limit 1) as guardian_name
        from app.change_requests r
        join app.members m on m.id = r.member_id and m.school_id = r.school_id
       where r.school_id = ${schoolId} and r.status = 'pending'
       order by r.created_at, r.id
       limit 200`),
  );
  return rows.map((r) => ({
    id: r.id, memberId: r.member_id, memberKind: r.kind, fullName: r.full_name, memberCode: r.member_code, field: r.field,
    current: r.field === "cpf" ? maskedCpfOf(r.cpf_ciphertext) : r.field === "birth_date" ? day(r.birth_date) : r.full_name,
    requested: shownValue(r.field, r.requested_value_ciphertext),
    createdAt: r.created_at,
    guardianName: r.guardian_name,
  }));
}

/** The member's own requests for one card, newest first. */
export async function ownChangeRequests(viewer: SessionIdentity, memberId: string): Promise<OwnChangeRequest[]> {
  const rows = await withUserTransaction(viewer, (tx) =>
    tx.execute<{ id: string; field: ChangeField; requested_value_ciphertext: string; status: ReviewStatus; reason: string | null; created_at: string; reviewed_at: string | null }>(sql`
      select id, field, requested_value_ciphertext, status, reason, created_at::text as created_at, reviewed_at::text as reviewed_at
        from app.change_requests
       where member_id = ${memberId} and requester_account_id = ${viewer.accountId}
       order by created_at desc, id
       limit 20`),
  );
  return rows.map((r) => ({
    id: r.id, field: r.field, requested: shownValue(r.field, r.requested_value_ciphertext), status: r.status,
    reason: r.reason, createdAt: r.created_at, reviewedAt: r.reviewed_at,
  }));
}

export interface CodeCandidates {
  /** Active cards with no account yet, per kind: who a printed code can still help. */
  withoutAccount: Record<RegistrableKind, number>;
  classGroups: string[];
}

export async function codeCandidates(viewer: SessionIdentity, schoolId: string): Promise<CodeCandidates> {
  return withUserTransaction(viewer, async (tx) => {
    const [[c], groups] = await Promise.all([
      tx.execute<{ students: number; employees: number }>(sql`
      select count(*) filter (where kind = 'student')::int as students, count(*) filter (where kind = 'employee')::int as employees
        from app.members where school_id = ${schoolId} and status = 'active' and account_id is null`),
      tx.execute<{ class_group: string }>(sql`
      select distinct sd.class_group
        from app.student_details sd join app.members m on m.id = sd.member_id
       where sd.school_id = ${schoolId} and sd.class_group is not null and m.status = 'active' and m.account_id is null
       order by sd.class_group
       limit 300`),
    ]);
    return { withoutAccount: { student: Number(c?.students ?? 0), employee: Number(c?.employees ?? 0) }, classGroups: groups.map((g) => g.class_group) };
  });
}
