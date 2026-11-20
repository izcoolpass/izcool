import postgres, { type TransactionSql } from "postgres";

/**
 * Integration harness. Every test runs in a transaction that is ALWAYS rolled back, so the test
 * database is left exactly as found. `asUser` reproduces what the app does per request
 * (src/shared/infrastructure/db/session.ts): role `authenticated` + JWT claims, inside a savepoint
 * so an expected failure does not abort the surrounding transaction.
 */
const url = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("DIRECT_DATABASE_URL is required for integration tests");

export const sql = postgres(url, { prepare: false, max: 4, onnotice: () => undefined });

export type Tx = TransactionSql;

class Rollback extends Error {}

export async function withRollback(work: (tx: Tx) => Promise<void>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await work(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

/** Runs `work` as the given account under RLS. Throws whatever Postgres throws. */
export async function asUser<T>(tx: Tx, accountId: string, work: (sp: Tx) => Promise<T>): Promise<T> {
  return tx.savepoint(async (sp) => {
    const claims = JSON.stringify({ sub: accountId, role: "authenticated" });
    await sp`select set_config('request.jwt.claims', ${claims}, true), set_config('request.jwt.claim.sub', ${accountId}, true)`;
    await sp`set local role authenticated`;
    const result = await work(sp as unknown as Tx);
    await sp`reset role`;
    await sp`select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true)`;
    return result;
  }) as Promise<T>;
}

/** Runs privileged statements in a savepoint so an expected failure leaves the test transaction usable. */
export function attempt<T>(tx: Tx, work: (sp: Tx) => Promise<T>): Promise<T> {
  return tx.savepoint((sp) => work(sp as unknown as Tx)) as Promise<T>;
}

/** Asserts `work` fails with a Postgres error whose code (and optionally message) matches. */
export async function expectPgError(promise: Promise<unknown>, code: string, message?: RegExp): Promise<void> {
  try {
    await promise;
  } catch (error) {
    const e = error as { code?: string; message?: string };
    if (e.code !== code) throw new Error(`expected SQLSTATE ${code}, got ${e.code}: ${e.message}`);
    if (message && !message.test(e.message ?? "")) throw new Error(`message ${e.message} does not match ${message}`);
    return;
  }
  throw new Error(`expected SQLSTATE ${code}, but the statement succeeded`);
}

export const PERMISSION_DENIED = "42501";
export const RLS_OR_CHECK_VIOLATION = "42501";
export const CHECK_VIOLATION = "23514";
export const UNIQUE_VIOLATION = "23505";
export const FK_VIOLATION = "23503";
export const RAISED = "P0001";
