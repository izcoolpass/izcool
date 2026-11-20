import "server-only";
import { sql } from "drizzle-orm";
import type { Actor } from "@/modules/identity";
import { offersReturnedSql } from "@/modules/offers";
import { executorOf, type SqlExecutor } from "@/shared/infrastructure/db/executor";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import { partnerActor } from "./wiring";

/**
 * What waits on the active profile, for the marks in the navigation. One transaction as the caller's
 * own session (RLS), scoped by the store of the ACTIVE profile, never by input.
 */

export interface StorePendingWork {
  /** Parcerias a school proposed and the store has not answered. */
  partnershipInvites: number;
  /** Offers a school refused: the store edits them to send them again. */
  offersReturned: number;
}

export interface PlatformPendingWork {
  /** Stores in "Aguardando": only the super admin can activate or block them. */
  storesAwaiting: number;
}

export async function partnershipInvitesSql(tx: SqlExecutor, partnerId: string): Promise<number> {
  const [row] = await tx.execute<{ n: number }>(sql`
    select count(*)::int as n from app.partnerships ps where ps.partner_id = ${partnerId} and ps.status = 'pending'`);
  return Number(row?.n ?? 0);
}

/** RLS decides the reach: every store for a super admin, only the visible ones for anybody else. */
export async function storesAwaitingSql(tx: SqlExecutor): Promise<number> {
  const [row] = await tx.execute<{ n: number }>(sql`select count(*)::int as n from app.partners p where p.status = 'pending'`);
  return Number(row?.n ?? 0);
}

export async function storePendingWork(actor: Actor): Promise<StorePendingWork> {
  const { partnerId } = partnerActor(actor);
  if (!partnerId) return { partnershipInvites: 0, offersReturned: 0 };
  return withUserTransaction({ accountId: actor.accountId }, async (tx) => {
    const exec = executorOf(tx);
    const [partnershipInvites, offersReturned] = await Promise.all([partnershipInvitesSql(exec, partnerId), offersReturnedSql(exec, partnerId)]);
    return { partnershipInvites, offersReturned };
  });
}

export async function platformPendingWork(actor: Actor): Promise<PlatformPendingWork> {
  if (actor.profile.kind !== "role" || actor.profile.role !== "super_admin") return { storesAwaiting: 0 };
  return { storesAwaiting: await withUserTransaction({ accountId: actor.accountId }, (tx) => storesAwaitingSql(executorOf(tx))) };
}
