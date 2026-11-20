import { sql } from "drizzle-orm";
import { ACTIVATION_DOCUMENTS, LEGAL_DOCUMENTS, legalBody } from "@/modules/privacy";
import { digest } from "@/shared/infrastructure/crypto/pii";
import { sha256Hex } from "@/shared/infrastructure/crypto/timing-safe";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import { serverEnv } from "@/shared/infrastructure/env";
import type { ActivationMatch, ConsentInput } from "../application/ports";

/**
 * Transaction-scoped identity steps shared by several use cases. They never open a transaction
 * themselves — the caller's transaction (and its audit rows) wraps them.
 */

/**
 * Binds a pending activation claim: member gets the account, code is consumed, claim dropped. Only
 * the code the claim was started with counts: a slip replaced in the meantime cancels the claim.
 */
export async function bindPendingClaim(tx: SqlExecutor, accountId: string): Promise<"bound" | "none" | "expired"> {
  const [claim] = await tx.execute<{ member_id: string; school_id: string; code_digest: string; live: boolean }>(sql`
    select member_id, school_id, code_digest, expires_at > now() as live
      from app_private.activation_claims where account_id = ${accountId} for update`);
  if (!claim) return "none";
  await tx.execute(sql`delete from app_private.activation_claims where account_id = ${accountId}`);
  if (!claim.live) return "expired";

  const [code] = await tx.execute<{ member_id: string }>(sql`
    select member_id from app.activation_codes
     where member_id = ${claim.member_id} and code_digest = ${claim.code_digest} and used_at is null and expires_at > now()
       for update`);
  const [clash] = await tx.execute(sql`select 1 from app.members where school_id = ${claim.school_id} and account_id = ${accountId}`);
  if (!code || clash) return "expired";

  const [bound] = await tx.execute<{ id: string }>(sql`
    update app.members set account_id = ${accountId}, activated_at = now()
     where id = ${claim.member_id} and account_id is null and status = 'active' returning id`);
  if (!bound) return "expired";
  await tx.execute(sql`update app.activation_codes set used_at = now() where member_id = ${claim.member_id}`);
  await tx.execute(sql`select app.write_audit('member.activate', 'member', ${claim.member_id}::uuid, ${claim.school_id}::uuid, null,
    null, ${JSON.stringify({ account_id: accountId })}::text::jsonb, null)`);
  return "bound";
}

/**
 * Saves the pending claim of an activation (one per account). AUTHZ-9: a LIVE claim for a different
 * member is kept, never silently replaced — otherwise anyone holding another card's code could swap
 * what the owner's pending link binds. The same member (a fresh code) or an expired claim is
 * replaced. The caller answers with the same generic success either way (anti-enumeration).
 */
export async function savePendingClaim(tx: SqlExecutor, accountId: string, match: ActivationMatch): Promise<"saved" | "kept_other"> {
  const rows = await tx.execute<{ account_id: string }>(sql`
    insert into app_private.activation_claims as c (account_id, member_id, school_id, code_digest)
    values (${accountId}, ${match.memberId}, ${match.schoolId}, ${match.codeDigest})
    on conflict (account_id) do update set member_id = excluded.member_id, school_id = excluded.school_id,
      code_digest = excluded.code_digest, created_at = now(), expires_at = now() + interval '24 hours'
      where c.member_id = excluded.member_id or c.expires_at <= now()
    returning c.account_id`);
  return rows.length > 0 ? "saved" : "kept_other";
}

export async function recordConsents(tx: SqlExecutor, input: ConsentInput): Promise<void> {
  const subject = digest(input.email.trim().toLowerCase(), serverEnv().PII_HMAC_KEY, "subject");
  for (const type of ACTIVATION_DOCUMENTS) {
    const { version } = LEGAL_DOCUMENTS[type];
    const hash = sha256Hex(legalBody(type));
    await tx.execute(sql`insert into app.legal_documents (doc_type, version, body_hash)
      values (${type}::app.consent_doc, ${version}, ${hash}) on conflict (doc_type, version) do nothing`);
    const [stored] = await tx.execute<{ body_hash: string }>(sql`
      select body_hash from app.legal_documents where doc_type = ${type}::app.consent_doc and version = ${version}`);
    // An edited text with the same version would make the stored proof lie: refuse loudly.
    if (stored?.body_hash !== hash) throw new Error(`legal document ${type}@${version} changed without a version bump`);
    await tx.execute(sql`insert into app.consents (account_id, subject_digest, doc_type, version, ip, user_agent)
      values (${input.accountId}, ${subject}, ${type}::app.consent_doc, ${version}, ${input.ip}::inet, ${input.userAgent?.slice(0, 400) ?? null})
      on conflict (account_id, doc_type, version) where account_id is not null do nothing`);
  }
}
