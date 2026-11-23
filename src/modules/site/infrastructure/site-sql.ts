import { sql } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import { isSuperAdminSql } from "@/shared/infrastructure/db/is-super-admin";
import { diffContent, isSiteKey, resolveSite, type ImageKey, type SiteImage, type StoredContent, type StoredImages } from "../domain/content";
import type { ContentPatch, ImageOutcome, SaveOutcome, SiteActor, SiteRow } from "../application/site-ports";

/** Transaction-scoped SQL of the site document (D130). The caller's transaction wraps it, audit row included. */

interface Row extends Record<string, unknown> {
  content: unknown;
  images: unknown;
  revision: number;
  updated_at: string | null;
}

/** postgres.js parses jsonb; a string only shows up when a driver hands the raw text back. */
const asObject = (value: unknown): Record<string, unknown> => {
  const parsed = typeof value === "string" ? (JSON.parse(value) as unknown) : value;
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
};

/** Only keys and shapes the domain knows survive the read (a hand-edited row cannot inject anything). */
function toRow(row: Row | undefined): SiteRow {
  if (!row) return { content: {}, images: {}, revision: 0, updatedAt: null };
  const resolved = resolveSite(asObject(row.content), asObject(row.images));
  const content: StoredContent = {};
  const stored = asObject(row.content);
  for (const key of Object.keys(stored)) {
    const value = stored[key];
    if (isSiteKey(key) && typeof value === "string" && value.trim() !== "") content[key] = value;
  }
  return { content, images: resolved.images, revision: Number(row.revision), updatedAt: row.updated_at };
}

const COLUMNS = sql`content, images, revision, to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as updated_at`;

export async function readSiteSql(tx: SqlExecutor): Promise<SiteRow> {
  const [row] = await tx.execute<Row>(sql`select ${COLUMNS} from app.site_settings where id = 1`);
  return toRow(row);
}

async function lockRow(tx: SqlExecutor): Promise<SiteRow> {
  await tx.execute(sql`insert into app.site_settings (id) values (1) on conflict (id) do nothing`);
  const [row] = await tx.execute<Row>(sql`select ${COLUMNS} from app.site_settings where id = 1 for update`);
  return toRow(row);
}

export async function saveContentSql(tx: SqlExecutor, actor: SiteActor, expectedRevision: number, patch: ContentPatch): Promise<SaveOutcome> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return { kind: "forbidden" };
  const current = await lockRow(tx);
  if (current.revision !== expectedRevision) return { kind: "stale" };
  const next: StoredContent = { ...current.content };
  for (const [key, value] of Object.entries(patch)) {
    if (!isSiteKey(key)) continue;
    if (value === null || value === undefined) delete next[key];
    else next[key] = value;
  }
  const diff = diffContent(current.content, next);
  const changed = new Set([...Object.keys(diff.before), ...Object.keys(diff.after)]).size;
  if (changed === 0) return { kind: "ok", revision: current.revision, changed: 0 };
  await tx.execute(sql`
    update app.site_settings set content = ${JSON.stringify(next)}::text::jsonb, revision = revision + 1, updated_by = ${actor.accountId}::uuid, updated_at = now()
     where id = 1`);
  await tx.execute(sql`
    select app.write_audit('site.content_updated', 'site_settings', null, null, null, ${JSON.stringify(diff.before)}::text::jsonb, ${JSON.stringify(diff.after)}::text::jsonb, null)`);
  return { kind: "ok", revision: current.revision + 1, changed };
}

export async function setImageSql(tx: SqlExecutor, actor: SiteActor, key: ImageKey, image: SiteImage | null): Promise<ImageOutcome> {
  if (!(await isSuperAdminSql(tx, actor.accountId))) return { kind: "forbidden" };
  const current = await lockRow(tx);
  const next: StoredImages = { ...current.images };
  if (image) next[key] = image;
  else delete next[key];
  // The revision is NOT bumped: an image change must not make a text form open elsewhere stale.
  await tx.execute(sql`update app.site_settings set images = ${JSON.stringify(next)}::text::jsonb, updated_by = ${actor.accountId}::uuid, updated_at = now() where id = 1`);
  const before = JSON.stringify({ key, image: current.images[key] ?? null });
  const after = JSON.stringify({ key, image });
  await tx.execute(sql`
    select app.write_audit(${image ? "site.image_set" : "site.image_removed"}, 'site_settings', null, null, null, ${before}::text::jsonb, ${after}::text::jsonb, null)`);
  return { kind: "ok", previous: current.images[key] ?? null };
}
