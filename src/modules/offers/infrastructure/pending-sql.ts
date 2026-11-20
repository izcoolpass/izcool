import "server-only";
import { sql } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";

/**
 * Offers that wait on someone, counted inside the caller's transaction as the caller's own session
 * (RLS is the second lock; the explicit school or store filter is the first). The numbers match what
 * the two offer screens list: archived offers never wait on anyone.
 */

/** Offers waiting for the school's decision (D103). The parceria filter lets the planner use the indexes. */
export async function offersAwaitingReviewSql(tx: SqlExecutor, schoolId: string): Promise<number> {
  const [row] = await tx.execute<{ n: number }>(sql`
    select count(*)::int as n
      from app.benefits b
     where b.school_id = ${schoolId} and b.approval_status = 'pending' and b.status <> 'archived'
       and b.partnership_id in (select ps.id from app.partnerships ps where ps.school_id = ${schoolId})`);
  return Number(row?.n ?? 0);
}

/** Offers a school refused: they wait on the store, which edits them to send them again (or archives them). */
export async function offersReturnedSql(tx: SqlExecutor, partnerId: string): Promise<number> {
  const [row] = await tx.execute<{ n: number }>(sql`
    select count(*)::int as n
      from app.benefits b
     where b.partner_id = ${partnerId} and b.approval_status = 'rejected' and b.status <> 'archived'`);
  return Number(row?.n ?? 0);
}
