import "server-only";
import { sql } from "drizzle-orm";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { log } from "@/shared/infrastructure/logger";
import { authAdmin } from "@/shared/infrastructure/supabase/privileged-admin";
import type { AuthUsers } from "../application/ports";

/**
 * D114: an existing app account with the same canonical e-mail (Gmail dots / +tag) wins over an Auth lookup by exact e-mail.
 * Idempotent: an Auth user left behind by an earlier failed attempt is reused. New users are
 * created UNCONFIRMED and without any email — the invite goes out from the outbox after commit.
 */
export const privilegedAuthUsers: AuthUsers = {
  async ensureUser(email, fullName) {
    const [existing] = await withSystemTransaction({ actorAccountId: null, purpose: "auth: find user by email" }, (tx) =>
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
      log.error("auth user not created", { code: error?.code ?? "unknown", status: error?.status });
      return null;
    }
    return data.user.id;
  },

  async changeEmail(accountId, email) {
    const { error } = await authAdmin().updateUserById(accountId, { email });
    if (!error) return "ok";
    if (error.code === "email_exists" || error.code === "user_already_exists") return "taken";
    if (error.code === "email_address_invalid") return "invalid";
    log.error("auth email not changed", { code: error.code ?? "unknown", status: error.status });
    return "error";
  },
};
