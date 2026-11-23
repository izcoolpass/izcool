import { sql } from "drizzle-orm";
import { ACTIVATION_TYPES, effectiveVersionsIn } from "@/modules/privacy";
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

/** D126: consent is recorded against the versions IN FORCE now (read from the database, never from the code). */
export async function recordConsents(tx: SqlExecutor, input: ConsentInput): Promise<void> {
  const subject = digest(input.email.trim().toLowerCase(), serverEnv().PII_HMAC_KEY, "subject");
  for (const doc of await effectiveVersionsIn(tx, ACTIVATION_TYPES)) {
    // The stored proof must be the hash of the stored text (the table check enforces it; refuse loudly if it ever lied).
    if (doc.body === null) throw new Error(`legal document ${doc.docType}@${doc.version} has no stored text to prove consent against`);
    if (sha256Hex(doc.body) !== doc.bodyHash) throw new Error(`legal document ${doc.docType}@${doc.version} does not match its hash`);
    await tx.execute(sql`insert into app.consents (account_id, subject_digest, doc_type, version, ip, user_agent)
      values (${input.accountId}, ${subject}, ${doc.docType}::app.consent_doc, ${doc.version}, ${input.ip}::inet, ${input.userAgent?.slice(0, 400) ?? null})
      on conflict (account_id, doc_type, version) where account_id is not null do nothing`);
  }
}

/**
 * D134: accepting the invite activates the guardianships the school created for this account (one
 * `guardianship.activated` audit row each, ids and relationship only, never the name or e-mail).
 * Returns how many were activated. A ward no longer open is left as invited.
 */
export async function activateGuardianships(tx: SqlExecutor, accountId: string): Promise<number> {
  const rows = await tx.execute<{ id: string; school_id: string; member_id: string; relationship: string }>(sql`
    update app.guardianships g set status = 'active', activated_at = now()
      from app.members m
      join app.schools s on s.id = m.school_id
     where g.guardian_account_id = ${accountId} and g.status = 'invited'
       and m.id = g.member_id and m.school_id = g.school_id
       -- A ward that is already closed or past 18 is not opened by a late invite (and its audit row would be out of scope).
       and app_private.ward_is_open('active', m.status, m.birth_date, s.time_zone)
    returning g.id, g.school_id, g.member_id, g.relationship`);
  for (const g of rows) {
    await tx.execute(sql`select app.write_audit('guardianship.activated', 'guardianship', ${g.id}::uuid, ${g.school_id}::uuid, null, null,
      ${JSON.stringify({ member_id: g.member_id, relationship: g.relationship })}::text::jsonb, null)`);
  }
  return rows.length;
}
