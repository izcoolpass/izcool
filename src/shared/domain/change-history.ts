/**
 * D133 — how an audit row reads to a person on an "Alterações" card of a school or a store.
 * The mapping is data (labels, personal keys), so each screen supplies its own.
 */

/** One row of the audit trail with the author already resolved. */
export interface HistoryRecord {
  id: string;
  at: string;
  action: string;
  actorName: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string | null;
}

export interface ChangeLine {
  label: string;
  /** Null for personal data: the audit keeps only that it changed. */
  before: string | null;
  after: string;
}

export interface ChangeEntry {
  id: string;
  at: string;
  title: string;
  author: string;
  changes: ChangeLine[];
  reason: string | null;
}

export interface ChangeSpec {
  /** pt-BR title of each audit action shown on the card. */
  titles: Readonly<Record<string, string>>;
  /** pt-BR label of each audit key; keys without one are skipped, never shown raw. */
  labels: Readonly<Record<string, string>>;
  /** Keys the audit stores only as "changed" (phone numbers). */
  personal: ReadonlySet<string>;
  /** How a stored value reads; the default shows "vazio" for nothing. */
  format?: (key: string, value: unknown) => string;
}

const EMPTY = "vazio";

export const defaultFormat = (_key: string, value: unknown): string => (value === null || value === undefined || value === "" ? EMPTY : String(value));

/** The platform's people, as the card names them. Only the super admin can write these rows. */
export const SUPPORT_AUTHOR = "Suporte";

export function toChangeEntry(r: HistoryRecord, spec: ChangeSpec): ChangeEntry {
  const after = r.after ?? {};
  const before = r.before ?? {};
  const format = spec.format ?? defaultFormat;
  const changes = Object.keys(after)
    .filter((k) => spec.labels[k])
    .map((k): ChangeLine =>
      spec.personal.has(k) ? { label: spec.labels[k]!, before: null, after: "alterado" } : { label: spec.labels[k]!, before: format(k, before[k]), after: format(k, after[k]) });
  return {
    id: r.id,
    at: r.at,
    title: spec.titles[r.action] ?? "Alteração",
    author: `${SUPPORT_AUTHOR}: ${r.actorName ?? "pessoa removida"}`,
    changes,
    reason: r.reason,
  };
}
