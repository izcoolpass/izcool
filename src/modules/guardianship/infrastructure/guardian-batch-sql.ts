import { sql } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import { joinFirstNames, type AccountStatus, type GuardianFacts, type GuardianPlan, type PlannedLink } from "../domain/import-guardians";

/**
 * D135 — the guardians of a student CSV, in batch. Transaction-scoped like guardian-sql.ts: the
 * caller (the import's apply transaction, privileged part) owns the transaction, so the links, the
 * outbox rows and the audit commit together with the members. Every set travels as ONE jsonb
 * parameter and is expanded with jsonb_to_recordset: no statement per row. Personal data (names,
 * e-mails) never goes into the audit.
 */

const json = (value: unknown) => sql`${JSON.stringify(value)}::text::jsonb`;

/** Existing links, accounts and the school day for the students and addresses of one file (4 reads, whatever the size). */
export async function loadGuardianFactsSql(tx: SqlExecutor, schoolId: string, memberIds: readonly string[], emails: readonly string[]): Promise<GuardianFacts> {
  const ids = json(memberIds);
  const [school] = await tx.execute<{ today: string }>(sql`select (now() at time zone time_zone)::date::text as today from app.schools where id = ${schoolId}`);
  if (!school) throw new Error("school not found");
  const links = memberIds.length === 0 ? [] : await tx.execute<{ member_id: string; guardian_account_id: string }>(sql`
    select member_id, guardian_account_id from app.guardianships
     where school_id = ${schoolId} and status in ('invited', 'active')
       and member_id in (select (jsonb_array_elements_text(${ids}))::uuid)`);
  const own = memberIds.length === 0 ? [] : await tx.execute<{ id: string; account_id: string }>(sql`
    select id, account_id from app.members
     where school_id = ${schoolId} and account_id is not null and id in (select (jsonb_array_elements_text(${ids}))::uuid)`);
  const found = emails.length === 0 ? [] : await tx.execute<{ id: string; status: AccountStatus; email_canonical: string }>(sql`
    select id, status::text as status, email_canonical::text as email_canonical from app.accounts
     where email_canonical in (select app_private.canonical_email(e) from jsonb_array_elements_text(${json(emails)}) e)`);

  const liveLinks = new Map<string, string[]>();
  for (const l of links) liveLinks.set(l.member_id, [...(liveLinks.get(l.member_id) ?? []), l.guardian_account_id]);
  return {
    today: school.today,
    liveLinks,
    memberAccounts: new Map(own.map((m) => [m.id, m.account_id])),
    accounts: new Map(found.map((a) => [a.email_canonical, { accountId: a.id, status: a.status }])),
  };
}

export interface GuardianApplyContext {
  schoolId: string;
  actorAccountId: string;
  /** The import job: part of the notice dedupe key and the audit entity. */
  jobId: string;
}

export interface GuardianApplyResult {
  linksActive: number;
  linksInvited: number;
  accountsCreated: number;
  notices: number;
  invites: number;
  /** Links dropped because no account could be prepared for the address (Auth user missing). */
  skipped: number;
}

/**
 * Creates the planned links of one import. `memberIdByKey` resolves the students this same import
 * created (by CPF digest); `newAccountIds` holds the Auth user id of each address that had no
 * account (canonical e-mail → id). A link whose student or account cannot be resolved is counted in
 * `skipped`. Active accounts get ONE notice listing all their children; every account still to be
 * invited gets ONE invite, whatever the number of children (accepting it activates all its links).
 */
export async function applyGuardianLinksSql(
  tx: SqlExecutor,
  ctx: GuardianApplyContext,
  plan: GuardianPlan,
  memberIdByKey: ReadonlyMap<string, string>,
  newAccountIds: ReadonlyMap<string, string>,
): Promise<GuardianApplyResult> {
  const accountOf = new Map(plan.accounts.map((a) => [a.key, { ...a, accountId: a.accountId ?? newAccountIds.get(a.key) ?? null }]));
  const usable: Array<PlannedLink & { memberId: string; accountId: string; mode: "activate" | "invite" }> = [];
  for (const link of plan.links) {
    const account = accountOf.get(link.accountKey);
    const memberId = link.memberId ?? memberIdByKey.get(link.targetKey);
    if (account?.accountId && memberId) usable.push({ ...link, memberId, accountId: account.accountId, mode: account.mode });
  }
  const skipped = plan.links.length - usable.length;
  const empty: GuardianApplyResult = { linksActive: 0, linksInvited: 0, accountsCreated: 0, notices: 0, invites: 0, skipped };
  if (usable.length === 0) return empty;

  const created = plan.accounts.filter((a) => a.accountId === null && newAccountIds.has(a.key) && usable.some((u) => u.accountKey === a.key));
  if (created.length > 0) {
    await tx.execute(sql`insert into app.accounts (id, full_name, email, status)
      select r.id, r.full_name, r.email, 'invited'::app.account_status
        from jsonb_to_recordset(${json(created.map((a) => ({ id: newAccountIds.get(a.key), full_name: a.name, email: a.email })))}) as r(id uuid, full_name text, email text)
      on conflict (id) do nothing`);
  }

  const inserted = await tx.execute<{ id: string; guardian_account_id: string }>(sql`
    insert into app.guardianships (school_id, member_id, guardian_account_id, guardian_name, relationship, status, created_by, activated_at)
    select ${ctx.schoolId}, r.member_id, r.account_id, r.name, r.relationship, r.status, ${ctx.actorAccountId},
           case when r.status = 'active' then now() end
      from jsonb_to_recordset(${json(usable.map((u) => ({ member_id: u.memberId, account_id: u.accountId, name: u.name, relationship: u.relationship, status: u.mode === "activate" ? "active" : "invited" })))})
           as r(member_id uuid, account_id uuid, name text, relationship text, status text)
    returning id, guardian_account_id`);
  const firstLink = new Map<string, string>();
  for (const row of inserted) if (!firstLink.has(row.guardian_account_id)) firstLink.set(row.guardian_account_id, row.id);

  const active = new Map<string, { name: string; children: string[] }>();
  const invited = new Map<string, string>();
  for (const u of usable) {
    if (u.mode === "activate") active.set(u.accountId, { name: u.name, children: [...(active.get(u.accountId)?.children ?? []), u.studentFirstName] });
    else if (!invited.has(u.accountId)) invited.set(u.accountId, u.name);
  }

  if (active.size > 0) {
    const [school] = await tx.execute<{ name: string }>(sql`select name from app.schools where id = ${ctx.schoolId}`);
    await tx.execute(sql`insert into app.outbox (topic, payload, dedupe_key)
      select 'email.notice',
             jsonb_build_object('kind', 'guardian_linked', 'to', a.email::text,
               'data', jsonb_build_object('childFirstName', r.children, 'childCount', r.child_count::text, 'schoolName', ${school?.name ?? ""}::text)),
             concat('guardian_linked:import:', ${ctx.jobId}::text, ':', a.id)
        from jsonb_to_recordset(${json([...active].map(([accountId, v]) => ({ account_id: accountId, children: joinFirstNames(v.children), child_count: v.children.length })))})
             as r(account_id uuid, children text, child_count int)
        join app.accounts a on a.id = r.account_id`);
  }
  if (invited.size > 0) {
    await tx.execute(sql`update app.outbox set status = 'failed', processed_at = now(), last_error = 'Substituído: um novo convite foi enviado.'
      where topic = 'auth.invite' and status = 'pending' and payload->>'account_id' in (select jsonb_array_elements_text(${json([...invited.keys()])}))`);
    await tx.execute(sql`insert into app.outbox (topic, payload, dedupe_key)
      select 'auth.invite', jsonb_build_object('account_id', a.id, 'email', a.email::text, 'full_name', r.full_name),
             concat('invite:', a.id, ':g:', r.link_id, ':', gen_random_uuid())
        from jsonb_to_recordset(${json([...invited].map(([accountId, name]) => ({ account_id: accountId, link_id: firstLink.get(accountId), full_name: name })))})
             as r(account_id uuid, link_id uuid, full_name text)
        join app.accounts a on a.id = r.account_id`);
  }

  const linksActive = usable.filter((u) => u.mode === "activate").length;
  const result: GuardianApplyResult = { linksActive, linksInvited: usable.length - linksActive, accountsCreated: created.length, notices: active.size, invites: invited.size, skipped };
  // One aggregated row for the whole batch: up to 2 links per student means thousands of rows per file, and the
  // audit chain is serialized. Each link carries created_by/created_at itself; the import job ties them together.
  await tx.execute(sql`select app.write_audit('guardianship.import_linked', 'import_job', ${ctx.jobId}::uuid, ${ctx.schoolId}::uuid, null, null,
    ${json({ links_active: result.linksActive, links_invited: result.linksInvited, accounts_created: result.accountsCreated, notices: result.notices, invites: result.invites, skipped })}, null)`);
  return result;
}
