import { integer, jsonb, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { app } from "./common";

/** D130: the marketing site's editable document. One row (id = 1), server-only (RLS on, no policy, no grant). */
export const siteSettings = app.table("site_settings", {
  id: smallint().primaryKey().default(1),
  content: jsonb().$type<Record<string, string>>().notNull().default({}),
  images: jsonb().$type<Record<string, { file: string; alt: string | null }>>().notNull().default({}),
  revision: integer().notNull().default(0),
  updatedBy: uuid(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** D131: one icon set per address slot (app, admin, test, marketing); `file_prefix` is the storage folder of the PNG sizes. */
export const brandIcons = app.table("brand_icons", {
  slot: text().primaryKey(),
  filePrefix: text().notNull(),
  updatedBy: uuid(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
