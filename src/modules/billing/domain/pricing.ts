import { cents, formatBrl, type Cents } from "@/shared/domain/money";

/** D132: plan and price rules that need no I/O. */

export const BULLET_MAX = 8;
export const BULLET_LENGTH = 80;
export const DESCRIPTION_MAX = 160;
export const PLAN_ID_PATTERN = /^[a-z0-9_]{2,40}$/;
/** D07: a titular carries up to 4 dependents in total (free ones plus the paid pack). */
export const DEPENDENTS_MAX = 4;

/** One bullet per non-blank line, trimmed; blank lines are dropped. Limits are checked by the schema. */
export function parseBullets(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** What the admin sees in the bullets box: one bullet per line. */
export function bulletsToText(bullets: readonly string[]): string {
  return bullets.join("\n");
}

/** Reads `features.bullets` leniently: anything that is not a list of strings is ignored. */
export function bulletsOf(features: unknown): string[] {
  if (typeof features !== "object" || features === null || !("bullets" in features)) return [];
  const raw = (features as { bullets: unknown }).bullets;
  if (!Array.isArray(raw)) return [];
  return raw.filter((b): b is string => typeof b === "string" && b.trim().length > 0).slice(0, BULLET_MAX);
}

export interface PlanRevenueRow {
  priceCents: number;
  activeSchools: number;
}

/** Theoretical monthly revenue: list price of each plan times its ACTIVE schools (trial and suspended pay nothing). */
export function theoreticalRevenue(rows: readonly PlanRevenueRow[]): Cents {
  return cents(rows.reduce((sum, r) => sum + r.priceCents * r.activeSchools, 0));
}

/** "2 dependentes" / "1 dependente". */
export function dependentsPhrase(count: number): string {
  return `${count} ${count === 1 ? "dependente" : "dependentes"}`;
}

/** What goes back into a price field: "1.290,00" (no currency symbol). */
export function priceInputValue(value: number): string {
  return formatBrl(value).replace("R$", "").trim();
}
