import "server-only";
import { sql } from "drizzle-orm";
import { rateLimiter, securityEvents } from "@/modules/security";
import { executorOf, type SqlExecutor } from "@/shared/infrastructure/db/executor";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import type { AccountProfile, AccountProfileDeps, AccountProfileStore } from "../application/account-profile";

/**
 * The person's own name and phone, as their own session: RLS (`accounts_update_self`) keeps it to
 * their row and the column grant to `full_name` and `phone`. The audit row says which fields
 * changed, never the values: a name and a phone are personal data and the trail is kept for years.
 */

type Row = { full_name: string; email: string; phone: string | null; email_changed_at: Date | string | null };

export async function readAccountProfileSql(tx: SqlExecutor, accountId: string): Promise<AccountProfile | null> {
  const [row] = await tx.execute<Row & Record<string, unknown>>(sql`select full_name, email::text as email, phone, email_changed_at from app.accounts where id = ${accountId}`);
  return row ? { fullName: row.full_name, email: row.email, phone: row.phone, emailChangedAt: row.email_changed_at ? new Date(row.email_changed_at) : null } : null;
}

export async function updateAccountProfileSql(tx: SqlExecutor, accountId: string, input: { fullName: string; phone: string | null }): Promise<"ok" | "not_found"> {
  const updated = await tx.execute(sql`update app.accounts set full_name = ${input.fullName}, phone = ${input.phone} where id = ${accountId} returning id`);
  if (updated.length === 0) return "not_found";
  await tx.execute(sql`select app.write_audit('account.profile', 'account', ${accountId}::uuid, null, null, null, ${JSON.stringify({ fields: ["full_name", "phone"] })}::text::jsonb, null)`);
  return "ok";
}

export const accountProfileStore: AccountProfileStore = {
  read: (accountId) => withUserTransaction({ accountId }, (tx) => readAccountProfileSql(executorOf(tx), accountId)),
  update: (accountId, input) => withUserTransaction({ accountId }, (tx) => updateAccountProfileSql(executorOf(tx), accountId, input)),
};

export function accountProfileDeps(): AccountProfileDeps {
  return { store: accountProfileStore, limiter: rateLimiter, events: securityEvents };
}
