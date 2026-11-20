import "server-only";
import { sql } from "drizzle-orm";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";

/**
 * Fallback for pg_cron (Blueprint §3.5): partitions ahead, purges by retention class. Idempotent,
 * so running it from both pg_cron and the Vercel cron is harmless.
 */
export async function runDailyMaintenance(): Promise<unknown> {
  const [row] = await withSystemTransaction({ actorAccountId: null, purpose: "cron: daily maintenance" }, (tx) =>
    tx.execute<{ result: unknown }>(sql`select app_private.daily_maintenance() as result`),
  );
  return row?.result ?? null;
}
