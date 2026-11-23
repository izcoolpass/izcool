import { sql, type SQL } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import { SEARCH_LIMIT } from "../application/read";
import type { AccountAuditEntry, AccountPage, AccountCard, AccountDetail, AccountRole, AccountSearch, AccountSecurityEvent, AccountSummary, SupportTarget } from "../application/ports";
import { ACCOUNTS_PAGE_SIZE, pageWindow } from "../domain/account-list";
import { escapeLike, type AccountStatus } from "../domain/support";

/** ISO-8601 text of a timestamptz (keeps the microseconds out of JS Date handling until display). */
const iso = (column: SQL) => sql`(to_json(${column}) #>> '{}')`;
const LIST_LIMIT = 20;

function searchCondition(query: AccountSearch): SQL {
  switch (query.kind) {
    case "email":
      // The canonical form (D114) finds Gmail variants; the prefix finds half-typed addresses.
      return sql`a.email_canonical = app_private.canonical_email(${query.value}::text) or a.email::text ilike ${`${escapeLike(query.value)}%`}`;
    case "cpf":
      return sql`a.id in (select m.account_id from app.members m where m.cpf_digest = ${query.digest} and m.account_id is not null)`;
    case "code":
      return sql`a.id in (select m.account_id from app.members m where m.member_code = ${query.code} and m.account_id is not null)`;
    case "name":
      return sql`a.full_name ilike ${`%${escapeLike(query.value)}%`}`;
  }
}

type SummaryRow = { id: string; full_name: string; email: string; status: AccountStatus; roles: string[]; member_count: number; created_at: string };

/**
 * Account summaries in a fixed number of queries: the page of accounts is picked first (`page` CTE), then
 * roles and card counts are aggregated for those ids only (joins, never a query per row).
 */
async function summariesSql(tx: SqlExecutor, where: SQL, order: "name" | "newest", limit: number, offset: number): Promise<AccountSummary[]> {
  const rows = await tx.execute<SummaryRow>(sql`
    with page as (
      select a.id, a.full_name, a.email::text as email, a.status::text as status, a.created_at
        from app.accounts a
       where ${where}
       order by ${order === "name" ? sql`a.full_name, a.id` : sql`a.created_at desc, a.id desc`}
       limit ${limit} offset ${offset})
    select p.id, p.full_name, p.email, p.status, ${iso(sql`p.created_at`)} as created_at,
           coalesce(r.roles, '{}') as roles, coalesce(c.n, 0) as member_count
      from page p
      left join (select ra.account_id, array_agg(distinct ra.role::text order by ra.role::text) as roles
                   from app.role_assignments ra where ra.status = 'active' and ra.account_id in (select id from page) group by ra.account_id) r on r.account_id = p.id
      left join (select m.account_id, count(*)::int as n
                   from app.members m where m.account_id in (select id from page) group by m.account_id) c on c.account_id = p.id
     order by ${order === "name" ? sql`p.full_name, p.id` : sql`p.created_at desc, p.id desc`}`);
  return rows.map((r) => ({ id: r.id, fullName: r.full_name, email: r.email, status: r.status, roles: r.roles, memberCount: r.member_count, createdAt: r.created_at }));
}

export async function searchAccountsSql(tx: SqlExecutor, query: AccountSearch): Promise<AccountSummary[]> {
  return summariesSql(tx, searchCondition(query), "name", SEARCH_LIMIT, 0);
}

/** Newest accounts first (`created_at desc, id desc` is stable); a filter narrows it with the search conditions. The page is clamped to the real total. */
export async function listAccountsSql(tx: SqlExecutor, filter: AccountSearch | null, requestedPage: number): Promise<AccountPage> {
  const where = filter ? searchCondition(filter) : sql`true`;
  const [count] = await tx.execute<{ total: number }>(sql`select count(*)::int as total from app.accounts a where ${where}`);
  const total = count?.total ?? 0;
  const window = pageWindow(total, requestedPage);
  const rows = await summariesSql(tx, where, "newest", ACCOUNTS_PAGE_SIZE, window.offset);
  return { rows, total, page: window.page, pageCount: window.pageCount };
}

export async function targetSql(tx: SqlExecutor, accountId: string): Promise<SupportTarget | null> {
  const [row] = await tx.execute<{ id: string; full_name: string; email: string; status: AccountStatus; is_super_admin: boolean }>(sql`
    select a.id, a.full_name, a.email::text as email, a.status::text as status,
           exists (select 1 from app.role_assignments ra where ra.account_id = a.id and ra.role = 'super_admin' and ra.status = 'active') as is_super_admin
      from app.accounts a where a.id = ${accountId}::uuid`);
  return row ? { id: row.id, fullName: row.full_name, email: row.email, status: row.status, isSuperAdmin: row.is_super_admin } : null;
}

export async function emailTakenSql(tx: SqlExecutor, email: string, exceptAccountId: string): Promise<boolean> {
  const [row] = await tx.execute<{ taken: boolean }>(sql`
    select exists (select 1 from app.accounts o where o.id <> ${exceptAccountId}::uuid and o.email_canonical = app_private.canonical_email(${email}::text)) as taken`);
  return row?.taken ?? false;
}

export async function partnerIdsSql(tx: SqlExecutor, accountId: string): Promise<string[]> {
  const rows = await tx.execute<{ partner_id: string }>(sql`
    select distinct ra.partner_id from app.role_assignments ra where ra.account_id = ${accountId}::uuid and ra.status = 'active' and ra.partner_id is not null`);
  return rows.map((r) => r.partner_id);
}

/**
 * Failed or blocked logins of the account (its non-reversible tag is in the event message) in the last day.
 * IPv4-mapped IPv6 is returned as plain IPv4, the same spelling `accountIpKey` gives the limiter key.
 */
export async function recentLoginIpsSql(tx: SqlExecutor, subjectTag: string): Promise<string[]> {
  const rows = await tx.execute<{ ip: string }>(sql`
    select distinct regexp_replace(host(ip), '^::ffff:', '', 'i') as ip from app.security_events
     where ip is not null and last_seen_at > now() - interval '1 day'
       and kind in ('auth.login_failed', 'rate_limit.login') and message like ${`conta ${subjectTag}%`}
     limit 50`);
  return rows.map((r) => r.ip);
}

/** The whole detail page in one transaction: a fixed number of queries, none per row. */
export async function accountDetailSql(tx: SqlExecutor, accountId: string): Promise<AccountDetail | null> {
  const [account] = await tx.execute<{
    id: string; full_name: string; email: string; status: AccountStatus; created_at: string; last_sign_in_at: string | null;
    email_changed_at: string | null; sessions: number; is_super_admin: boolean;
  }>(sql`
    select a.id, a.full_name, a.email::text as email, a.status::text as status,
           ${iso(sql`a.created_at`)} as created_at, ${iso(sql`u.last_sign_in_at`)} as last_sign_in_at, ${iso(sql`a.email_changed_at`)} as email_changed_at,
           (select count(*)::int from auth.sessions s where s.user_id = a.id) as sessions,
           exists (select 1 from app.role_assignments ra where ra.account_id = a.id and ra.role = 'super_admin' and ra.status = 'active') as is_super_admin
      from app.accounts a left join auth.users u on u.id = a.id
     where a.id = ${accountId}::uuid`);
  if (!account) return null;

  const [roles, cards, events, audit] = await Promise.all([
    tx.execute<{ id: string; role: string; status: string; scope_name: string | null }>(sql`
      select ra.id, ra.role::text as role, ra.status::text as status, coalesce(s.name, n.name, p.trade_name) as scope_name
        from app.role_assignments ra
        left join app.schools s on s.id = ra.school_id
        left join app.networks n on n.id = ra.network_id
        left join app.partners p on p.id = ra.partner_id
       where ra.account_id = ${accountId}::uuid
       order by ra.status, ra.role, scope_name`),
    tx.execute<{ id: string; school_name: string; member_code: string; kind: string; status: string }>(sql`
      select m.id, s.name as school_name, m.member_code, m.kind::text as kind, m.status::text as status
        from app.members m join app.schools s on s.id = m.school_id
       where m.account_id = ${accountId}::uuid order by m.created_at desc`),
    tx.execute<{ id: string; kind: string; severity: string; at: string; path: string | null }>(sql`
      select e.id, e.kind, e.severity::text as severity, ${iso(sql`e.last_seen_at`)} as at, e.path
        from app.security_events e where e.actor_account_id = ${accountId}::uuid
       order by e.last_seen_at desc limit ${LIST_LIMIT}`),
    tx.execute<{ id: string; action: string; at: string; as_actor: boolean; actor_name: string | null }>(sql`
      select x.id, x.action, ${iso(sql`x.created_at`)} as at, x.as_actor, act.full_name as actor_name
        from (
          (select l.id, l.action, l.created_at, l.actor_account_id, false as as_actor from app.audit_logs l
            where l.entity = 'account' and l.entity_id = ${accountId}::uuid order by l.created_at desc limit ${LIST_LIMIT})
          union all
          (select l.id, l.action, l.created_at, l.actor_account_id, true as as_actor from app.audit_logs l
            where l.actor_account_id = ${accountId}::uuid and not (l.entity = 'account' and l.entity_id = ${accountId}::uuid) order by l.created_at desc limit ${LIST_LIMIT})
        ) x left join app.accounts act on act.id = x.actor_account_id
       order by x.created_at desc limit ${LIST_LIMIT}`),
  ]);

  return {
    id: account.id,
    fullName: account.full_name,
    email: account.email,
    status: account.status,
    createdAt: account.created_at,
    lastSignInAt: account.last_sign_in_at,
    emailChangedAt: account.email_changed_at,
    activeSessions: account.sessions,
    isSuperAdmin: account.is_super_admin,
    roles: roles.map((r): AccountRole => ({ id: r.id, role: r.role, status: r.status, scopeName: r.scope_name })),
    cards: cards.map((c): AccountCard => ({ id: c.id, schoolName: c.school_name, memberCode: c.member_code, kind: c.kind, status: c.status })),
    securityEvents: events.map((e): AccountSecurityEvent => ({ id: e.id, kind: e.kind, severity: e.severity, at: e.at, path: e.path })),
    auditEntries: audit.map((a): AccountAuditEntry => ({ id: a.id, action: a.action, at: a.at, actorName: a.actor_name, asActor: a.as_actor })),
  };
}
