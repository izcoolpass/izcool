/**
 * Product metrics contract (R1). Pure: no SDK, no process access. There are minors among the users,
 * so an event never carries who did it: only closed enums, counts, booleans and tenant-level ids
 * (school). Anything not listed here is dropped before it reaches the adapter.
 */

type PropRule = readonly string[] | "uuid" | "boolean" | "count";

const OFFER_TYPES = [
  "permanente", "relampago", "aniversario", "primeira_visita", "evento", "estoque_limitado", "reconquista", "horario_morto", "progressiva",
] as const;
const REVIEW_STATUSES = ["pending", "approved", "rejected"] as const;
const DECISIONS = ["approved", "rejected"] as const;

/** Event name → allowed property keys and the shape of each value. The ONLY place that grows. */
const EVENT_SPEC = {
  member_activated: { method: ["login_link", "invite"] },
  photo_submitted: { school_id: "uuid" },
  photo_reviewed: { school_id: "uuid", decision: DECISIONS },
  offer_created: { offer_type: OFFER_TYPES, approval: REVIEW_STATUSES },
  offer_reviewed: { decision: DECISIONS },
  redemption_confirmed: { offer_type: OFFER_TYPES, value_mode: ["estimated", "real"] },
  redemption_cancelled: {},
  courtesy_granted: {},
} as const satisfies Record<string, Record<string, PropRule>>;

type Spec = typeof EVENT_SPEC;

export type AnalyticsEvent = keyof Spec;

type ValueOf<R> = R extends readonly (infer V)[] ? V : R extends "boolean" ? boolean : R extends "count" ? number : string;

export type AnalyticsProps<E extends AnalyticsEvent> = { [K in keyof Spec[E]]?: ValueOf<Spec[E][K]> };

export type CleanProps = Record<string, string | number | boolean>;

/** Server-side port. Fire-and-forget: it never throws and never makes the use case wait. */
export interface Analytics {
  track<E extends AnalyticsEvent>(event: E, props: AnalyticsProps<E>): void;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function accepts(rule: PropRule, value: unknown): boolean {
  if (Array.isArray(rule)) return typeof value === "string" && rule.includes(value);
  if (rule === "uuid") return typeof value === "string" && UUID.test(value);
  if (rule === "boolean") return typeof value === "boolean";
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/**
 * Keeps only the whitelisted keys whose value has the allowed shape. Returns null for an event name
 * outside the closed union (a caller that bypassed the types).
 */
export function sanitizeEventProps(event: string, props: Record<string, unknown>): CleanProps | null {
  if (!Object.hasOwn(EVENT_SPEC, event)) return null;
  const spec: Record<string, PropRule> = EVENT_SPEC[event as AnalyticsEvent];
  const clean: CleanProps = {};
  for (const [key, rule] of Object.entries(spec)) {
    const value = props[key];
    if (accepts(rule, value)) clean[key] = value as string | number | boolean;
  }
  return clean;
}

const LONG_DIGITS = /\d{6,}/;
const HAS_UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const TOKEN_LIKE = /^[A-Za-z0-9_-]{32,}$/;

/**
 * Pageview URL without anything personal: no query, no fragment, and every path segment that holds
 * an id (UUID, 6+ digits, token-like) becomes `:id`. Accepts an absolute URL or a path.
 */
export function sanitizeAnalyticsUrl(raw: string): string {
  const origin = /^https?:\/\/[^/?#]+/i.exec(raw)?.[0] ?? "";
  const rest = raw.slice(origin.length).split(/[?#]/, 1)[0] ?? "";
  const path = rest
    .split("/")
    .map((segment) => (HAS_UUID.test(segment) || LONG_DIGITS.test(segment) || TOKEN_LIKE.test(segment) ? ":id" : segment))
    .join("/");
  return `${origin}${path || (origin ? "" : "/")}`;
}

const URL_PROPERTIES = ["$current_url", "$pathname", "$referrer", "$initial_referrer", "$initial_current_url", "$initial_pathname"] as const;

/** `sanitize_properties` hook of posthog-js: every URL-like property goes through the URL sanitizer. */
export function sanitizeAnalyticsProperties<T extends Record<string, unknown>>(properties: T): T {
  const out: Record<string, unknown> = { ...properties };
  for (const key of URL_PROPERTIES) {
    const value = out[key];
    if (typeof value === "string" && value) out[key] = sanitizeAnalyticsUrl(value);
  }
  return out as T;
}
