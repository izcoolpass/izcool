import "server-only";
import { sql } from "drizzle-orm";
import { database, type Transaction } from "./connection";
import { countTransaction } from "./trips";

/** What the DB needs to know about the caller. `accountId` comes from a server-verified JWT. */
export interface SessionIdentity {
  accountId: string;
  /** Trusted client IP (platform header only, V19); recorded by write_audit. */
  requestIp?: string | undefined;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Runs `work` in ONE transaction as the Postgres role `authenticated` with the caller's claims, so
 * RLS policies and column grants apply to every statement (defense in depth under the app checks).
 * Claims are bound parameters — never string-interpolated (hardening over the Drizzle docs sample).
 *
 * One setup statement switches the role (`set_config('role', …)`, as Supabase's Data API does) and
 * is sent BEFORE `work` starts, without waiting for its answer: postgres.js keeps the order of the
 * statements on the transaction's connection, so `work`'s first query travels pipelined right
 * behind it and already runs as `authenticated` (tests/integration/db-session.test.ts pins this).
 * If the setup fails, the transaction is aborted and its error is the one thrown.
 */
export async function withUserTransaction<T>(identity: SessionIdentity, work: (tx: Transaction) => Promise<T>): Promise<T> {
  if (!UUID.test(identity.accountId)) throw new Error("invalid account id");
  const claims = JSON.stringify({ sub: identity.accountId, role: "authenticated" });
  countTransaction();
  return database().transaction(async (tx) => {
    const setup = tx
      .execute(sql`select
        set_config('role', 'authenticated', true),
        set_config('request.jwt.claims', ${claims}, true),
        set_config('request.jwt.claim.sub', ${identity.accountId}, true),
        set_config('app.request_ip', ${identity.requestIp ?? ""}, true)`)
      .then(() => undefined);
    const [, result] = await Promise.all([setup, work(tx)]);
    return result;
  });
}
