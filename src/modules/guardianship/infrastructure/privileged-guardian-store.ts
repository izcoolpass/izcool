import "server-only";
import { sql } from "drizzle-orm";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { log } from "@/shared/infrastructure/logger";
import { authAdmin } from "@/shared/infrastructure/supabase/privileged-admin";
import type { GuardianAuthUsers, GuardianshipStore, ScopedActor } from "../application/ports";
import { addGuardianSql, resendGuardianSql, revokeGuardianSql } from "./guardian-sql";

/**
 * Creating a guardian writes an account and a link that no session may create, so it runs on the
 * privileged connection. The use case already checked the actor and the budget; every statement is
 * scoped to the actor school (see guardian-sql.ts) and the actor is recorded as the audit author.
 */

const context = (actor: ScopedActor, purpose: string) => ({ actorAccountId: actor.accountId, requestIp: actor.requestIp ?? undefined, purpose });

export const privilegedGuardianStore: GuardianshipStore = {
  async accountByEmail(email) {
    const [row] = await withSystemTransaction({ actorAccountId: null, purpose: "guardian: find account by e-mail" }, (tx) =>
      tx.execute<{ id: string; status: "invited" | "active" | "suspended" }>(sql`
        select id, status::text as status from app.accounts where email_canonical = app_private.canonical_email(${email}::text)`),
    );
    return row ? { accountId: row.id, status: row.status } : null;
  },
  add: (actor, input, plan, accountId) => withSystemTransaction(context(actor, "guardian: add link"), (tx) => addGuardianSql(executorOf(tx), actor, input, plan, accountId)),
  revoke: (actor, id, reason) => withSystemTransaction(context(actor, "guardian: revoke link"), (tx) => revokeGuardianSql(executorOf(tx), actor, id, reason)),
  resend: (actor, id) => withSystemTransaction(context(actor, "guardian: resend invite"), (tx) => resendGuardianSql(executorOf(tx), actor, id)),
};

/** Idempotent: an Auth user left by an earlier failed attempt is reused; new ones are created unconfirmed, with no e-mail (the outbox sends the invite). */
export const privilegedGuardianAuthUsers: GuardianAuthUsers = {
  async ensureUser(email, fullName) {
    const [existing] = await withSystemTransaction({ actorAccountId: null, purpose: "guardian: find auth user" }, (tx) =>
      tx.execute<{ id: string }>(sql`
        select id from (
          select 1 as source, id from app.accounts where email_canonical = app_private.canonical_email(${email}::text)
          union all
          select 2 as source, id from auth.users where lower(email) = ${email.toLowerCase()}
        ) found order by source limit 1`),
    );
    if (existing) return existing.id;
    const { data, error } = await authAdmin().createUser({ email, email_confirm: false, user_metadata: { full_name: fullName } });
    if (error || !data.user) {
      log.error("guardian auth user not created", { code: error?.code ?? "unknown", status: error?.status });
      return null;
    }
    return data.user.id;
  },
};
