import { sql } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import type { AddOutcome, ResendOutcome, RevokeOutcome, ScopedActor } from "../application/ports";
import { firstName, GUARDIAN_LIMIT, isUnder18, type AcceptedPlan, type AddGuardianInput } from "../domain/guardianship";

/**
 * D134 — transaction-scoped steps of the guardian use cases. They never open a transaction: the
 * caller (privileged store, or the integration test harness) wraps them, so the link, the outbox row
 * and the audit row commit together. Personal data (name, e-mail) never goes into the audit.
 */

const json = (value: object) => sql`${JSON.stringify(value)}::text::jsonb`;

/** Pending invites of this account are replaced (D114): a link that went to the wrong inbox stops working once the new one is delivered. */
async function cancelPendingInvites(tx: SqlExecutor, accountId: string): Promise<void> {
  await tx.execute(sql`update app.outbox set status = 'failed', processed_at = now(), last_error = 'Substituído: um novo convite foi enviado.'
    where topic = 'auth.invite' and status = 'pending' and payload->>'account_id' = ${accountId}`);
}

async function queueInvite(tx: SqlExecutor, accountId: string, guardianshipId: string, fullName: string): Promise<void> {
  await tx.execute(sql`insert into app.outbox (topic, payload, dedupe_key)
    select 'auth.invite', jsonb_build_object('account_id', a.id, 'email', a.email::text, 'full_name', ${fullName}::text),
           concat('invite:', a.id, ':g:', ${guardianshipId}::text, ':', gen_random_uuid())
      from app.accounts a where a.id = ${accountId}`);
}

export async function addGuardianSql(
  tx: SqlExecutor,
  actor: ScopedActor,
  input: AddGuardianInput,
  plan: AcceptedPlan,
  newAccountId: string | null,
): Promise<AddOutcome> {
  // The student must be a card of THIS school (tenant check) and stays locked until commit, so two
  // schools staff adding at once cannot both take the last place.
  const [member] = await tx.execute<{ id: string; full_name: string; account_id: string | null; birth_date: string; today: string; school_name: string }>(sql`
    select m.id, m.full_name, m.account_id, m.birth_date::text as birth_date, s.name as school_name,
           (now() at time zone s.time_zone)::date::text as today
      from app.members m join app.schools s on s.id = m.school_id
     where m.id = ${input.memberId} and m.school_id = ${actor.schoolId} and m.kind = 'student' and m.status in ('active', 'suspended')
       for update of m`);
  if (!member) return { kind: "member_not_found" };
  if (!isUnder18(member.birth_date, member.today)) return { kind: "adult" };

  const accountId = plan.kind === "invite_new" ? newAccountId : plan.accountId;
  if (!accountId) throw new Error("guardian account missing");
  if (member.account_id === accountId) return { kind: "own_account" };

  const [taken] = await tx.execute(sql`select 1 from app.guardianships where member_id = ${member.id} and guardian_account_id = ${accountId} and status in ('invited', 'active')`);
  if (taken) return { kind: "duplicate" };
  const [live] = await tx.execute<{ n: number }>(sql`select count(*)::int as n from app.guardianships where member_id = ${member.id} and status in ('invited', 'active')`);
  if ((live?.n ?? 0) >= GUARDIAN_LIMIT) return { kind: "limit" };

  if (plan.kind === "invite_new") {
    await tx.execute(sql`insert into app.accounts (id, full_name, email, status) values (${accountId}, ${input.fullName}, ${input.email}, 'invited') on conflict (id) do nothing`);
  }
  const active = plan.kind === "activate";
  const [link] = await tx.execute<{ id: string }>(sql`
    insert into app.guardianships (school_id, member_id, guardian_account_id, guardian_name, relationship, status, created_by, activated_at)
    values (${actor.schoolId}, ${member.id}, ${accountId}, ${input.fullName}, ${input.relationship}, ${active ? "active" : "invited"},
            ${actor.accountId}, ${active ? sql`now()` : sql`null`})
    returning id`);
  if (!link) throw new Error("guardianship not created");

  await tx.execute(sql`select app.write_audit('guardianship.created', 'guardianship', ${link.id}::uuid, ${actor.schoolId}::uuid, null, null,
    ${json({ member_id: member.id, relationship: input.relationship, status: active ? "active" : "invited" })}, null)`);
  if (active) {
    await tx.execute(sql`select app.write_audit('guardianship.activated', 'guardianship', ${link.id}::uuid, ${actor.schoolId}::uuid, null, null,
      ${json({ member_id: member.id, relationship: input.relationship })}, null)`);
    await tx.execute(sql`insert into app.outbox (topic, payload, dedupe_key)
      select 'email.notice', jsonb_build_object('kind', 'guardian_linked', 'to', a.email::text,
               'data', jsonb_build_object('childFirstName', ${firstName(member.full_name)}::text, 'schoolName', ${member.school_name}::text)),
             ${`guardian_linked:${link.id}`}
        from app.accounts a where a.id = ${accountId}`);
  } else {
    await cancelPendingInvites(tx, accountId);
    await queueInvite(tx, accountId, link.id, input.fullName);
  }
  return { kind: "created", status: active ? "active" : "invited" };
}

export async function revokeGuardianSql(tx: SqlExecutor, actor: ScopedActor, guardianshipId: string, reason: string): Promise<RevokeOutcome> {
  const [link] = await tx.execute<{ id: string; member_id: string; relationship: string; status: string; guardian_account_id: string }>(sql`
    select id, member_id, relationship, status, guardian_account_id from app.guardianships
     where id = ${guardianshipId} and school_id = ${actor.schoolId} and status <> 'revoked' for update`);
  if (!link) return "not_found";
  await tx.execute(sql`update app.guardianships set status = 'revoked', revoked_at = now(), revoked_by = ${actor.accountId}, revoke_reason = ${reason}
    where id = ${link.id}`);
  if (link.status === "invited") {
    // The invite that is still waiting no longer leads anywhere.
    await tx.execute(sql`update app.outbox set status = 'failed', processed_at = now(), last_error = 'Substituído: o vínculo foi removido.'
      where topic = 'auth.invite' and status = 'pending' and dedupe_key like ${`invite:${link.guardian_account_id}:g:${link.id}%`}`);
  }
  await tx.execute(sql`select app.write_audit('guardianship.revoked', 'guardianship', ${link.id}::uuid, ${actor.schoolId}::uuid, null,
    ${json({ status: link.status })}, ${json({ member_id: link.member_id, relationship: link.relationship, status: "revoked" })}, null)`);
  return "ok";
}

export async function resendGuardianSql(tx: SqlExecutor, actor: ScopedActor, guardianshipId: string): Promise<ResendOutcome> {
  const [link] = await tx.execute<{ id: string; status: string; guardian_account_id: string; guardian_name: string }>(sql`
    select id, status, guardian_account_id, guardian_name from app.guardianships
     where id = ${guardianshipId} and school_id = ${actor.schoolId} and status <> 'revoked' for update`);
  if (!link) return "not_found";
  if (link.status !== "invited") return "not_invited";
  await cancelPendingInvites(tx, link.guardian_account_id);
  await queueInvite(tx, link.guardian_account_id, link.id, link.guardian_name);
  return "ok";
}
