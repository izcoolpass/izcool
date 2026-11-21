import "server-only";
import { sql } from "drizzle-orm";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import type { AccountStatus, ActivationMatch, IdentityStore } from "../application/ports";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { bindPendingClaim, recordConsents, savePendingClaim } from "./identity-sql";

/**
 * Identity writes that have no user-scoped equivalent (the caller is not yet active, or the data is
 * Auth-adjacent). Each method is ONE transaction and writes its audit row inside it (V14).
 */

export const privilegedIdentityStore: Omit<IdentityStore, "sessionContext"> = {
  async loginEmailForCpf(cpfDigest) {
    const rows = await withSystemTransaction({ actorAccountId: null, purpose: "login: resolve CPF" }, (tx) =>
      tx.execute<{ email: string }>(sql`
        select distinct a.email::text as email from app.members m join app.accounts a on a.id = m.account_id
         where m.cpf_digest = ${cpfDigest} and m.account_id is not null limit 2`),
    );
    // Two accounts behind one CPF is a data problem; never guess which one the person meant.
    return rows.length === 1 ? rows[0]!.email : null;
  },

  async accountByEmail(email) {
    const [row] = await withSystemTransaction({ actorAccountId: null, purpose: "identity: account by email" }, (tx) =>
      tx.execute<{ id: string; status: AccountStatus; email: string }>(sql`
        select id, status, email::text as email from app.accounts where email_canonical = app_private.canonical_email(${email}::text)`),
    );
    return row ?? null;
  },

  async acceptInvite(input) {
    return withSystemTransaction({ actorAccountId: input.accountId, requestIp: input.ip ?? undefined, purpose: "invite: activate account" }, async (tx) => {
      const [activated] = await tx.execute(sql`
        update app.accounts set status = 'active', email_verified_at = coalesce(email_verified_at, now())
         where id = ${input.accountId} and status = 'invited' returning id`);
      if (!activated) return "not_invited" as const;
      await recordConsents(executorOf(tx), input);
      const claim = await bindPendingClaim(executorOf(tx), input.accountId);
      await tx.execute(sql`select app.write_audit('account.activate', 'account', ${input.accountId}::uuid, null, null,
        '{"status":"invited"}'::jsonb, '{"status":"active"}'::jsonb, null)`);
      return claim === "bound" ? ("ok_bound" as const) : ("ok" as const);
    });
  },

  async matchActivation({ codeDigest, cpfDigest, birthDate }) {
    const [row] = await withSystemTransaction({ actorAccountId: null, purpose: "activation: match code" }, (tx) =>
      tx.execute<{ member_id: string; school_id: string; full_name: string }>(sql`
        select m.id as member_id, m.school_id, m.full_name
          from app.activation_codes ac
          join app.members m on m.id = ac.member_id and m.school_id = ac.school_id
          join app.schools s on s.id = m.school_id and s.status in ('trial', 'active')
         where ac.code_digest = ${codeDigest} and m.cpf_digest = ${cpfDigest} and m.birth_date = ${birthDate}::date
           and ac.used_at is null and ac.expires_at > now() and m.account_id is null and m.status = 'active'`),
    );
    return row ? ({ memberId: row.member_id, schoolId: row.school_id, fullName: row.full_name, codeDigest } satisfies ActivationMatch) : null;
  },

  async createActivationClaim({ accountId, email, fullName, match, newAccount }) {
    return withSystemTransaction({ actorAccountId: null, purpose: "activation: pending claim" }, async (tx) => {
      if (newAccount) {
        await tx.execute(sql`insert into app.accounts (id, full_name, email, status)
          values (${accountId}, ${fullName}, ${email}, 'invited') on conflict (id) do nothing`);
      }
      return savePendingClaim(executorOf(tx), accountId, match);
    });
  },

  async completeActivation(accountId) {
    return withSystemTransaction({ actorAccountId: accountId, purpose: "activation: bind member" }, (tx) => bindPendingClaim(executorOf(tx), accountId));
  },

  async recordPasswordChange(accountId, reason, ip) {
    await withSystemTransaction({ actorAccountId: accountId, requestIp: ip ?? undefined, purpose: "audit: password change" }, (tx) =>
      tx.execute(sql`select app.write_audit(${`account.password_${reason}`}, 'account', ${accountId}::uuid, null, null, null, null, null)`),
    );
  },

  async emailChangeState(accountId) {
    const [row] = await withSystemTransaction({ actorAccountId: accountId, purpose: "account: read e-mail change state" }, (tx) =>
      tx.execute<{ email: string; email_changed_at: Date | string | null }>(sql`
        select email::text as email, email_changed_at from app.accounts where id = ${accountId}`),
    );
    return row ? { email: row.email, emailChangedAt: row.email_changed_at ? new Date(row.email_changed_at) : null } : null;
  },

  async applyEmailChange(accountId, email) {
    return withSystemTransaction({ actorAccountId: accountId, purpose: "account: apply email change" }, async (tx) => {
      const [row] = await tx.execute<{ outcome: string }>(sql`select app_private.apply_email_change(${accountId}::uuid, ${email}::text) as outcome`);
      if (row?.outcome === "ok") return { status: "ok" as const };
      const [account] = await tx.execute<{ email: string }>(sql`select email::text as email from app.accounts where id = ${accountId}`);
      const status = row?.outcome === "same" || row?.outcome === "taken" ? row.outcome : "too_soon";
      return { status, appEmail: account?.email ?? email };
    });
  },

  async suspendAccount({ accountId, actorAccountId, reason }) {
    await withSystemTransaction({ actorAccountId, purpose: "identity: suspend account" }, async (tx) => {
      const [before] = await tx.execute<{ status: AccountStatus }>(sql`select status from app.accounts where id = ${accountId} for update`);
      if (!before) throw new Error("account not found");
      await tx.execute(sql`update app.accounts set status = 'suspended' where id = ${accountId}`);
      // Revocation is immediate: refresh tokens die with the sessions, and the guard sees session_live = false.
      await tx.execute(sql`delete from auth.sessions where user_id = ${accountId}`);
      await tx.execute(sql`select app.write_audit('account.suspend', 'account', ${accountId}::uuid, null, null,
        ${JSON.stringify({ status: before.status })}::text::jsonb, '{"status":"suspended"}'::jsonb, ${reason})`);
    });
  },
};
