import { sql, type SQL } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import { DOC_META, DOC_TYPES, isLegalDocType, type LegalDocType } from "../domain/documents";
import type { AccountVersion } from "../domain/effective";
import type { AccountVersions, Draft, DocumentVersion, VersionSummary } from "../application/ports";

/**
 * Transaction-scoped SQL of the legal documents (D126). Nothing here opens a transaction: the caller's
 * transaction (and its audit row) wraps it. Timestamps travel as ISO strings built in SQL (no
 * microsecond loss through JS, no driver-dependent Date parsing).
 */
const iso = (column: string): SQL => sql.raw(`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);

const VERSION_COLUMNS = sql`d.doc_type::text as doc_type, d.version, d.title, d.body_hash, d.requires_reacceptance,
  ${iso("d.effective_at")} as effective_at, ${iso("d.published_at")} as published_at, a.full_name as published_by_name`;
const VERSION_FROM = sql`from app.legal_documents d left join app.accounts a on a.id = d.published_by`;

interface VersionRow extends Record<string, unknown> {
  doc_type: string;
  version: string;
  title: string | null;
  body?: string | null;
  body_hash: string;
  requires_reacceptance: boolean;
  effective_at: string;
  published_at: string;
  published_by_name: string | null;
}

function toVersion(row: VersionRow): DocumentVersion {
  return {
    docType: row.doc_type as LegalDocType,
    version: row.version,
    title: row.title,
    body: row.body ?? null,
    bodyHash: row.body_hash,
    effectiveAt: row.effective_at,
    publishedAt: row.published_at,
    requiresReacceptance: row.requires_reacceptance,
    publishedByName: row.published_by_name,
  };
}

const typeList = (types: readonly LegalDocType[]): SQL => sql.join(types.map((t) => sql`${t}`), sql`, `);

/** `at` null = the database clock (no app/DB skew window for a version published "today"). Same rule as the domain's `effectiveVersion`: greatest `effective_at <= at`, tie: the later published. */
export async function effectiveSql(tx: SqlExecutor, types: readonly LegalDocType[], at: Date | null): Promise<DocumentVersion[]> {
  if (types.length === 0) return [];
  const rows = await tx.execute<VersionRow>(sql`
    select distinct on (d.doc_type) ${VERSION_COLUMNS}, d.body ${VERSION_FROM}
     where d.doc_type::text in (${typeList(types)}) and d.effective_at <= ${at ? sql`${at.toISOString()}::timestamptz` : sql`now()`}
     order by d.doc_type, d.effective_at desc, d.published_at desc`);
  return rows.map(toVersion);
}

export async function versionSql(tx: SqlExecutor, type: LegalDocType, version: string): Promise<DocumentVersion | null> {
  const [row] = await tx.execute<VersionRow>(sql`
    select ${VERSION_COLUMNS}, d.body ${VERSION_FROM} where d.doc_type = ${type}::app.consent_doc and d.version = ${version}`);
  return row ? toVersion(row) : null;
}

export async function scheduledSql(tx: SqlExecutor, type: LegalDocType): Promise<DocumentVersion | null> {
  const [row] = await tx.execute<VersionRow>(sql`
    select ${VERSION_COLUMNS}, d.body ${VERSION_FROM}
     where d.doc_type = ${type}::app.consent_doc and d.effective_at > now() order by d.effective_at limit 1`);
  return row ? toVersion(row) : null;
}

export async function versionsSql(tx: SqlExecutor, types: readonly LegalDocType[]): Promise<Omit<VersionSummary, "status">[]> {
  const rows = await tx.execute<VersionRow & { acceptances: number }>(sql`
    select ${VERSION_COLUMNS},
           (select count(*)::int from app.consents c where c.doc_type = d.doc_type and c.version = d.version) as acceptances
      ${VERSION_FROM}
     where d.doc_type::text in (${typeList(types)})
     order by d.effective_at desc, d.published_at desc`);
  return rows.map((row) => {
    const { body: _body, ...rest } = toVersion(row);
    return { ...rest, acceptances: row.acceptances };
  });
}

export async function draftSql(tx: SqlExecutor, type: LegalDocType): Promise<Draft | null> {
  const [row] = await tx.execute<{ title: string; body: string; requires_reacceptance: boolean; effective_on: string | null; updated_at: string }>(sql`
    select title, body, requires_reacceptance, effective_on::text as effective_on, ${iso("updated_at")} as updated_at
      from app.legal_document_drafts where doc_type = ${type}::app.consent_doc`);
  return row ? { docType: type, title: row.title, body: row.body, requiresReacceptance: row.requires_reacceptance, effectiveOn: row.effective_on, updatedAt: row.updated_at } : null;
}

export async function draftTypesSql(tx: SqlExecutor): Promise<LegalDocType[]> {
  const rows = await tx.execute<{ doc_type: string }>(sql`select doc_type::text as doc_type from app.legal_document_drafts`);
  return rows.map((r) => r.doc_type).filter(isLegalDocType);
}

/** In-database check that the actor is an ACTIVE super admin (defence in depth: the use case already checked). */
export async function isSuperAdminSql(tx: SqlExecutor, accountId: string): Promise<boolean> {
  const rows = await tx.execute(sql`
    select 1 from app.role_assignments where account_id = ${accountId}::uuid and role = 'super_admin' and status = 'active' limit 1`);
  return rows.length > 0;
}

/** `(doc_type, audience role)` pairs of the documents, from the single source in the domain. */
function audienceValues(): SQL {
  return sql.join(DOC_TYPES.map((t) => sql`(${t}, ${DOC_META[t].audience}::text)`), sql`, `);
}

/**
 * Every version of the documents THIS account must accept (everyone: termos and privacidade; the
 * role holders: their contract), with whether the account consented to exactly that version, in ONE
 * query, plus the database clock. The rule itself is the domain's `pendingDocuments`.
 */
export async function accountVersionsSql(tx: SqlExecutor, accountId: string): Promise<AccountVersions> {
  const rows = await tx.execute<{ doc_type: string; version: string; effective_at: string; published_at: string; requires_reacceptance: boolean; accepted: boolean; db_now: string }>(sql`
    select d.doc_type::text as doc_type, d.version, ${iso("d.effective_at")} as effective_at, ${iso("d.published_at")} as published_at,
           d.requires_reacceptance, ${iso("now()")} as db_now,
           exists (select 1 from app.consents c where c.account_id = ${accountId}::uuid and c.doc_type = d.doc_type and c.version = d.version) as accepted
      from app.legal_documents d
      join (values ${audienceValues()}) as a (doc_type, role) on a.doc_type::app.consent_doc = d.doc_type
     where a.role is null
        or exists (select 1 from app.role_assignments ra where ra.account_id = ${accountId}::uuid and ra.status = 'active' and ra.role::text = a.role)`);
  const versions: AccountVersion[] = rows.map((r) => ({
    docType: r.doc_type as LegalDocType,
    version: r.version,
    effectiveAt: new Date(r.effective_at),
    publishedAt: new Date(r.published_at),
    requiresReacceptance: r.requires_reacceptance,
    accepted: r.accepted,
  }));
  return { at: new Date(rows[0]?.db_now ?? Date.now()), versions };
}
