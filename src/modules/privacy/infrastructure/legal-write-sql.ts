import { sql } from "drizzle-orm";
import { digest } from "@/shared/infrastructure/crypto/pii";
import { sha256Hex } from "@/shared/infrastructure/crypto/timing-safe";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import { serverEnv } from "@/shared/infrastructure/env";
import { pendingDocuments } from "../domain/effective";
import { DOC_META, type LegalDocType } from "../domain/documents";
import { versionName } from "../domain/version-name";
import type { AcceptOutcome, AcceptRequest, CancelOutcome, Draft, PendingDocument, PrivacyActor, PublishOutcome, PublishPlan, RequestContext } from "../application/ports";
import { accountVersionsSql, isSuperAdminSql } from "./legal-sql";

/** Write steps of the legal documents. Each runs inside the caller's transaction, audit row included. */

const lock = (tx: SqlExecutor, type: LegalDocType) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`app.legal_documents:${type}`}))`);

export async function saveDraftSql(tx: SqlExecutor, actor: PrivacyActor, draft: Omit<Draft, "updatedAt">): Promise<"saved" | "forbidden"> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return "forbidden";
  await tx.execute(sql`
    insert into app.legal_document_drafts (doc_type, title, body, requires_reacceptance, effective_on, updated_by, updated_at)
    values (${draft.docType}::app.consent_doc, ${draft.title}, ${draft.body}, ${draft.requiresReacceptance}, ${draft.effectiveOn}::date, ${actor.accountId}::uuid, now())
    on conflict (doc_type) do update set title = excluded.title, body = excluded.body, requires_reacceptance = excluded.requires_reacceptance,
      effective_on = excluded.effective_on, updated_by = excluded.updated_by, updated_at = now()`);
  return "saved";
}

export async function discardDraftSql(tx: SqlExecutor, actor: PrivacyActor, type: LegalDocType): Promise<"discarded" | "forbidden"> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return "forbidden";
  await tx.execute(sql`delete from app.legal_document_drafts where doc_type = ${type}::app.consent_doc`);
  return "discarded";
}

/** Publish: insert the version, drop the draft, audit. One pending schedule per document. */
export async function publishSql(tx: SqlExecutor, actor: PrivacyActor, plan: PublishPlan): Promise<PublishOutcome> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return { kind: "forbidden" };
  await lock(tx, plan.docType);
  const [pending] = await tx.execute<{ version: string }>(sql`
    select version from app.legal_documents where doc_type = ${plan.docType}::app.consent_doc and effective_at > now() limit 1`);
  if (pending) return { kind: "scheduled_exists", version: pending.version };

  const taken = await tx.execute<{ version: string }>(sql`
    select version from app.legal_documents where doc_type = ${plan.docType}::app.consent_doc and left(version, 10) = ${plan.effectiveOn}`);
  const version = versionName(plan.effectiveOn, taken.map((r) => r.version));
  const hash = sha256Hex(plan.body);
  // Today: in force right away; a future date: midnight in America/Sao_Paulo.
  const [row] = await tx.execute<{ effective_at: string }>(sql`
    insert into app.legal_documents (doc_type, version, body_hash, title, body, requires_reacceptance, effective_at, published_by)
    values (${plan.docType}::app.consent_doc, ${version}, ${hash}, ${plan.title}, ${plan.body}, ${plan.requiresReacceptance},
            case when ${plan.effectiveOn}::date <= (now() at time zone 'America/Sao_Paulo')::date then now()
                 else (${plan.effectiveOn}::date)::timestamp at time zone 'America/Sao_Paulo' end,
            ${actor.accountId}::uuid)
    returning to_char(effective_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as effective_at`);
  const effectiveAt = row?.effective_at ?? "";
  await tx.execute(sql`delete from app.legal_document_drafts where doc_type = ${plan.docType}::app.consent_doc`);
  const after = JSON.stringify({ doc_type: plan.docType, version, effective_at: effectiveAt, requires_reacceptance: plan.requiresReacceptance, body_hash: hash });
  await tx.execute(sql`select app.write_audit('legal_document.published', 'legal_document', null, null, null, null, ${after}::text::jsonb, null)`);
  return { kind: "published", version, effectiveAt };
}

export async function cancelScheduledSql(tx: SqlExecutor, actor: PrivacyActor, type: LegalDocType, version: string): Promise<CancelOutcome> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return "forbidden";
  await lock(tx, type);
  const [row] = await tx.execute<{ future: boolean; consents: boolean }>(sql`
    select d.effective_at > now() as future,
           exists (select 1 from app.consents c where c.doc_type = d.doc_type and c.version = d.version) as consents
      from app.legal_documents d where d.doc_type = ${type}::app.consent_doc and d.version = ${version}`);
  if (!row) return "not_found";
  if (!row.future) return "not_scheduled";
  if (row.consents) return "has_consents";
  await tx.execute(sql`delete from app.legal_documents where doc_type = ${type}::app.consent_doc and version = ${version}`);
  const after = JSON.stringify({ doc_type: type, version });
  await tx.execute(sql`select app.write_audit('legal_document.schedule_cancelled', 'legal_document', null, null, null, null, ${after}::text::jsonb, null)`);
  return "cancelled";
}

/** Texts of the given (already known effective) versions, in one query. */
async function pendingTexts(tx: SqlExecutor, items: readonly { docType: LegalDocType; version: string; effectiveAt: Date }[]): Promise<PendingDocument[]> {
  if (items.length === 0) return [];
  const pairs = sql.join(items.map((i) => sql`(${i.docType}, ${i.version})`), sql`, `);
  const rows = await tx.execute<{ doc_type: string; version: string; title: string | null; body: string | null; body_hash: string }>(sql`
    select d.doc_type::text as doc_type, d.version, d.title, d.body, d.body_hash
      from app.legal_documents d join (values ${pairs}) as p (doc_type, version) on p.doc_type::app.consent_doc = d.doc_type and p.version = d.version`);
  return items.map((i) => {
    const row = rows.find((r) => r.doc_type === i.docType && r.version === i.version);
    return {
      docType: i.docType,
      version: i.version,
      title: row?.title ?? DOC_META[i.docType].defaultTitle,
      body: row?.body ?? null,
      bodyHash: row?.body_hash ?? "",
      effectiveAt: i.effectiveAt.toISOString(),
    };
  });
}

export async function pendingSql(tx: SqlExecutor, accountId: string): Promise<PendingDocument[]> {
  const { at, versions } = await accountVersionsSql(tx, accountId);
  return pendingTexts(tx, pendingDocuments(versions, at));
}

/** Accepts only versions in force AND pending for this account; the account id is the session's. */
export async function acceptSql(tx: SqlExecutor, accountId: string, items: readonly AcceptRequest[], request: RequestContext): Promise<AcceptOutcome> {
  const { at, versions } = await accountVersionsSql(tx, accountId);
  const pending = pendingDocuments(versions, at);
  const ok = items.every((i) => pending.some((p) => p.docType === i.docType && p.version === i.version));
  if (!ok) return { kind: "not_pending" };
  const [account] = await tx.execute<{ email: string }>(sql`select email::text as email from app.accounts where id = ${accountId}::uuid`);
  if (!account) return { kind: "no_account" };
  const subject = digest(account.email.trim().toLowerCase(), serverEnv().PII_HMAC_KEY, "subject");
  for (const item of items) {
    await tx.execute(sql`
      insert into app.consents (account_id, subject_digest, doc_type, version, ip, user_agent)
      values (${accountId}::uuid, ${subject}, ${item.docType}::app.consent_doc, ${item.version}, ${request.ip}::inet, ${request.userAgent?.slice(0, 400) ?? null})
      on conflict (account_id, doc_type, version) where account_id is not null do nothing`);
  }
  const after = JSON.stringify({ documents: items.map((i) => ({ doc_type: i.docType, version: i.version })) });
  await tx.execute(sql`select app.write_audit('consent.accepted', 'account', ${accountId}::uuid, null, null, null, ${after}::text::jsonb, null)`);
  return { kind: "accepted", count: items.length };
}
