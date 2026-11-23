import { sql, type SQL } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import type { EditDecision, EditOutcome, MemberEditRequest, StoredMember } from "../application/edit-ports";
import type { MemberChanges } from "../domain/member-edit";

/**
 * D128 — one edit inside the caller's transaction, which runs as the actor's own session: RLS
 * (`managed_school_ids`, which is every school for the super admin) and the column grants re-check
 * every statement; the explicit `school_id` filters are the application-level ownership check.
 */

type Row = {
  kind: "student" | "employee"; activated: boolean; own: boolean; full_name: string; cpf_digest: string; cpf_ciphertext: string;
  birth_date: string; email: string | null; phone: string | null; valid_until: string | null;
  enrollment_code: string | null; course: string | null; class_group: string | null; job_title: string | null; department: string | null;
};

const toStored = (r: Row): StoredMember => ({
  kind: r.kind, activated: r.activated, own: r.own, fullName: r.full_name, cpfDigest: r.cpf_digest, cpfSealed: r.cpf_ciphertext,
  birthDate: r.birth_date, email: r.email, phone: r.phone, validUntil: r.valid_until,
  enrollmentCode: r.enrollment_code, course: r.course, classGroup: r.class_group, jobTitle: r.job_title, department: r.department,
});

function memberSets(c: MemberChanges, cpf: { digest: string; sealed: string } | null): SQL[] {
  const sets: SQL[] = [];
  if (c.fullName !== undefined) sets.push(sql`full_name = ${c.fullName}`);
  if (cpf) sets.push(sql`cpf_digest = ${cpf.digest}`, sql`cpf_ciphertext = ${cpf.sealed}`);
  if (c.birthDate !== undefined) sets.push(sql`birth_date = ${c.birthDate}::date`);
  if (c.email !== undefined) sets.push(sql`email = ${c.email}`);
  if (c.phone !== undefined) sets.push(sql`phone = ${c.phone}`);
  if (c.validUntil !== undefined) sets.push(sql`valid_until = ${c.validUntil}::date`);
  return sets;
}

function detailSets(c: MemberChanges, kind: "student" | "employee"): SQL[] {
  const sets: SQL[] = [];
  if (kind === "student") {
    if (c.enrollmentCode !== undefined) sets.push(sql`enrollment_code = ${c.enrollmentCode}`);
    if (c.course !== undefined) sets.push(sql`course = ${c.course}`);
    if (c.classGroup !== undefined) sets.push(sql`class_group = ${c.classGroup}`);
  } else {
    if (c.jobTitle !== undefined) sets.push(sql`job_title = ${c.jobTitle}`);
    if (c.department !== undefined) sets.push(sql`department = ${c.department}`);
  }
  return sets;
}

/** Locked read → decision → update of the changed columns → audit with before and after. A duplicate CPF or e-mail raises 23505. */
export async function editMemberSql(tx: SqlExecutor, req: MemberEditRequest, decide: (current: StoredMember) => EditDecision): Promise<Exclude<EditOutcome, { conflicts: unknown }>> {
  const [row] = await tx.execute<Row>(sql`
    select m.kind, m.account_id is not null as activated, m.id in (select app.my_household_member_ids()) as own,
           m.full_name, m.cpf_digest, m.cpf_ciphertext, m.birth_date::text as birth_date, m.email::text as email, m.phone,
           m.valid_until::text as valid_until, sd.enrollment_code, sd.course, sd.class_group, ed.job_title, ed.department
      from app.members m
      left join app.student_details sd on sd.member_id = m.id
      left join app.employee_details ed on ed.member_id = m.id
     where m.id = ${req.memberId} and m.school_id = ${req.schoolId} and m.kind = ${req.kind}::app.member_kind
       for update of m`);
  if (!row) return "not_found";
  if (req.mode === "school" && row.own) return "own_card";
  const decision = decide(toStored(row));
  if (!decision.ok) return { refusal: decision.reason === "nothing_changed" ? { reason: "nothing_changed" } : { reason: decision.reason, fields: decision.fields } };

  const { changes, before, after } = decision.plan;
  const sets = memberSets(changes, decision.cpf);
  if (sets.length > 0) {
    const updated = await tx.execute(sql`update app.members set ${sql.join(sets, sql`, `)}
      where id = ${req.memberId} and school_id = ${req.schoolId} returning id`);
    if (updated.length === 0) return "not_found";
  }
  const details = detailSets(changes, req.kind);
  if (details.length > 0) {
    const table = req.kind === "student" ? sql`app.student_details` : sql`app.employee_details`;
    await tx.execute(sql`update ${table} set ${sql.join(details, sql`, `)} where member_id = ${req.memberId} and school_id = ${req.schoolId}`);
  }
  const action = req.mode === "admin" ? "support.member_update" : "member.update";
  await tx.execute(sql`select app.write_audit(${action}, 'member', ${req.memberId}::uuid, ${req.schoolId}::uuid, null,
    ${JSON.stringify(before)}::text::jsonb, ${JSON.stringify(after)}::text::jsonb, ${req.reason})`);
  return { changed: Object.keys(after) };
}
