import { sql } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import type { EmailChangeOutcome, StatusOutcome, UnlockReport } from "../application/ports";

/**
 * Statement-level writers of the support tools. Each takes the caller's transaction, so one use case
 * is one transaction with its audit row inside (the audit actor is the transaction's jwt sub).
 */

export async function recordPasswordResetSql(tx: SqlExecutor, accountId: string, reason: string): Promise<void> {
  await tx.execute(sql`select app.write_audit('support.password_reset', 'account', ${accountId}::uuid, null::uuid, null::uuid, null::jsonb, null::jsonb, ${reason})`);
}

export async function signOutEverywhereSql(tx: SqlExecutor, accountId: string, reason: string): Promise<{ sessions: number }> {
  // Refresh tokens reference their session with ON DELETE CASCADE, so they die with it (same
  // statement identity suspension has relied on since US2.7). Access tokens expire within the JWT
  // lifetime, but the guard sees `session_live = false` on the very next request.
  const rows = await tx.execute<{ n: number }>(sql`
    with gone as (delete from auth.sessions where user_id = ${accountId}::uuid returning 1) select count(*)::int as n from gone`);
  const sessions = rows[0]?.n ?? 0;
  // The person is told (D117), at the account's current address, in this same transaction.
  await tx.execute(sql`insert into app.outbox (topic, payload)
    select 'email.notice', jsonb_build_object('kind', 'support_signed_out', 'to', a.email::text, 'data', '{}'::jsonb) from app.accounts a where a.id = ${accountId}::uuid`);
  await tx.execute(sql`select app.write_audit('support.sign_out', 'account', ${accountId}::uuid, null::uuid, null::uuid, null::jsonb,
    ${JSON.stringify({ sessions })}::text::jsonb, ${reason})`);
  return { sessions };
}

export async function changeEmailSql(tx: SqlExecutor, accountId: string, email: string, reason: string): Promise<EmailChangeOutcome> {
  const [row] = await tx.execute<{ outcome: EmailChangeOutcome }>(sql`select app_private.support_change_email(${accountId}::uuid, ${email}, ${reason}) as outcome`);
  return row?.outcome ?? "not_found";
}

export async function setStatusSql(tx: SqlExecutor, accountId: string, status: "active" | "suspended", reason: string): Promise<StatusOutcome> {
  const [row] = await tx.execute<{ outcome: StatusOutcome }>(sql`select app_private.support_set_status(${accountId}::uuid, ${status}, ${reason}) as outcome`);
  return row?.outcome ?? "not_found";
}

/** Retires pending invites for the account and queues a fresh one (one pending invite at a time). */
export async function resendInviteSql(tx: SqlExecutor, accountId: string, reason: string): Promise<"queued" | "not_invited"> {
  const [target] = await tx.execute<{ email: string; full_name: string }>(sql`
    select a.email::text as email, a.full_name from app.accounts a where a.id = ${accountId}::uuid and a.status = 'invited' for update`);
  if (!target) return "not_invited";
  await tx.execute(sql`update app.outbox set status = 'failed', processed_at = now(), last_error = 'Substituído por um novo envio.'
    where topic = 'auth.invite' and status = 'pending' and payload->>'account_id' = ${accountId}`);
  await tx.execute(sql`insert into app.outbox (topic, payload) values ('auth.invite',
    ${JSON.stringify({ account_id: accountId, email: target.email, full_name: target.full_name })}::text::jsonb)`);
  await tx.execute(sql`select app.write_audit('support.resend_invite', 'account', ${accountId}::uuid, null::uuid, null::uuid, null::jsonb, null::jsonb, ${reason})`);
  return "queued";
}

/**
 * Deletes the given rate-limit buckets (already digested), resets the failed-PIN count and lock of
 * the stores' attendants, and audits the number of rows touched.
 */
export async function unlockAttemptsSql(
  tx: SqlExecutor,
  accountId: string,
  buckets: ReadonlyArray<{ bucket: string; keyDigest: string }>,
  partnerIds: readonly string[],
  reason: string,
): Promise<UnlockReport> {
  let limitRows = 0;
  if (buckets.length > 0) {
    const pairs = sql.join(buckets.map((b) => sql`(${b.bucket}, ${b.keyDigest})`), sql`, `);
    const rows = await tx.execute<{ n: number }>(sql`
      with gone as (delete from app.rate_limit_hits where (bucket, key_digest) in (${pairs}) returning 1) select count(*)::int as n from gone`);
    limitRows = rows[0]?.n ?? 0;
  }
  let attendantsReset = 0;
  if (partnerIds.length > 0) {
    const ids = sql.join(partnerIds.map((id) => sql`${id}::uuid`), sql`, `);
    const rows = await tx.execute<{ n: number }>(sql`
      with reset as (
        update app.partner_staff set failed_attempts = 0, locked_until = null
         where partner_id in (${ids}) and (failed_attempts > 0 or locked_until is not null) returning 1)
      select count(*)::int as n from reset`);
    attendantsReset = rows[0]?.n ?? 0;
  }
  await tx.execute(sql`select app.write_audit('support.unlock_attempts', 'account', ${accountId}::uuid, null::uuid, null::uuid, null::jsonb,
    ${JSON.stringify({ limitRows, attendantsReset })}::text::jsonb, ${reason})`);
  return { limitRows, attendantsReset };
}
