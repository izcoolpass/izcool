import "server-only";
import { sql } from "drizzle-orm";
import { database, type Transaction } from "./connection";
import { countTransaction } from "./trips";

export interface SystemContext {
  /** Who triggered the system work (recorded as the audit actor); null for cron/system jobs. */
  actorAccountId: string | null;
  requestIp?: string | undefined;
  /** Short reason shown in code review / logs: why this bypasses RLS. */
  purpose: string;
}

/**
 * Privileged transaction as the table owner — RLS does NOT apply. Only for work that has no
 * user-scoped equivalent: Auth side effects, the counter engine, activation, retention, outbox.
 * ESLint restricts imports of this module to `*\/infrastructure/privileged*.ts` files.
 */
export async function withSystemTransaction<T>(context: SystemContext, work: (tx: Transaction) => Promise<T>): Promise<T> {
  if (context.purpose.trim().length < 5) throw new Error("privileged work must state its purpose");
  countTransaction();
  return database().transaction(async (tx) => {
    // Sent before `work` without waiting: pipelined in order on the connection (see session.ts).
    const setup = tx
      .execute(sql`select
        set_config('request.jwt.claim.sub', ${context.actorAccountId ?? ""}, true),
        set_config('app.request_ip', ${context.requestIp ?? ""}, true),
        set_config('application_name', ${`izcool-pass-system:${context.purpose.slice(0, 40)}`}, true)`)
      .then(() => undefined);
    const [, result] = await Promise.all([setup, work(tx)]);
    return result;
  });
}
