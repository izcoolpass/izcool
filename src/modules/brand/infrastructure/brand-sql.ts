import { sql } from "drizzle-orm";
import { isSuperAdminSql } from "@/shared/infrastructure/db/is-super-admin";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import { isBrandSlot, type BrandSlot } from "../domain/slots";
import type { BrandActor, BrandIconRow, ClearOutcome, SetOutcome } from "../application/ports";

/** Transaction-scoped SQL of the icons (D131). The caller's transaction wraps it, audit row included. */

export async function listIconsSql(tx: SqlExecutor): Promise<BrandIconRow[]> {
  const rows = await tx.execute<{ slot: string; file_prefix: string; updated_at: string }>(sql`
    select slot, file_prefix, to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as updated_at from app.brand_icons order by slot`);
  return rows.flatMap((r) => (isBrandSlot(r.slot) ? [{ slot: r.slot, filePrefix: r.file_prefix, updatedAt: r.updated_at }] : []));
}

export async function setIconSql(tx: SqlExecutor, actor: BrandActor, slot: BrandSlot, prefix: string): Promise<SetOutcome> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return { kind: "forbidden" };
  const [before] = await tx.execute<{ file_prefix: string }>(sql`select file_prefix from app.brand_icons where slot = ${slot} for update`);
  await tx.execute(sql`
    insert into app.brand_icons (slot, file_prefix, updated_by, updated_at) values (${slot}, ${prefix}, ${actor.accountId}::uuid, now())
    on conflict (slot) do update set file_prefix = excluded.file_prefix, updated_by = excluded.updated_by, updated_at = now()`);
  const was = JSON.stringify({ slot, file_prefix: before?.file_prefix ?? null });
  const now = JSON.stringify({ slot, file_prefix: prefix });
  await tx.execute(sql`select app.write_audit('brand.icon_set', 'brand_icon', null, null, null, ${was}::text::jsonb, ${now}::text::jsonb, null)`);
  return { kind: "ok", previous: before?.file_prefix ?? null };
}

export async function clearIconSql(tx: SqlExecutor, actor: BrandActor, slot: BrandSlot): Promise<ClearOutcome> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return { kind: "forbidden" };
  const [gone] = await tx.execute<{ file_prefix: string }>(sql`delete from app.brand_icons where slot = ${slot} returning file_prefix`);
  if (!gone) return { kind: "not_found" };
  const was = JSON.stringify({ slot, file_prefix: gone.file_prefix });
  const now = JSON.stringify({ slot, file_prefix: null });
  await tx.execute(sql`select app.write_audit('brand.icon_reset', 'brand_icon', null, null, null, ${was}::text::jsonb, ${now}::text::jsonb, null)`);
  return { kind: "ok", previous: gone.file_prefix };
}
