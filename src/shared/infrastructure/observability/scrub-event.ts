import { scrub } from "../logger/scrub";

/**
 * Removes personal data from a Sentry event / transaction / breadcrumb before it leaves the process.
 * Pure and SDK-free (works on the plain JSON the SDK builds), so it runs in node, edge and browser.
 * Anything it cannot prove harmless is dropped rather than kept.
 */

/** Keys whose value is never sent, at any depth (compared lowercase). */
const DROPPED_KEYS = new Set([
  "cookie", "cookies", "set-cookie", "authorization", "proxy-authorization", "x-api-key",
  "x-forwarded-for", "x-real-ip", "x-vercel-forwarded-for", "x-vercel-ip-city", "forwarded",
  "query_string", "ip_address", "email", "username", "password", "senha", "token", "secret",
]);

/** Keys that hold a URL or route: the query string and fragment go, ids stay out via the scrubber. */
const URL_KEYS = new Set(["url", "from", "to", "transaction", "request_url"]);
const MAX_DEPTH = 12;

/** `https://x/y?cpf=123#z` → `https://x/y`; a bare path loses its query the same way. */
export function stripQuery(text: string): string {
  return text.replace(/([?#]).*$/s, "");
}

/** Query strings that sit inside free text (messages, exception values): `https://x/y?a=1` → `https://x/y`. */
const EMBEDDED_QUERY = /(https?:\/\/[^\s"'<>?#]+|\s\/[^\s"'<>?#]*)\?[^\s"'<>]*/g;

function scrubString(value: string, key: string | undefined): string {
  const text = key && URL_KEYS.has(key) ? stripQuery(value) : value.replace(EMBEDDED_QUERY, "$1");
  return scrub(text);
}

function walk(value: unknown, key: string | undefined, depth: number): unknown {
  if (typeof value === "string") return scrubString(value, key);
  if (value === null || typeof value !== "object") return value;
  // Past the limit nothing is inspected, so nothing is kept.
  if (depth > MAX_DEPTH) return "[truncated]";
  if (Array.isArray(value)) return value.map((item) => walk(item, key, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (DROPPED_KEYS.has(k.toLowerCase())) continue;
    out[k] = walk(v, k.toLowerCase(), depth + 1);
  }
  return out;
}

/** Scrubs any Sentry payload (event, transaction, breadcrumb). The user block and the request body are removed whole. */
export function scrubSentryPayload<T>(payload: T): T {
  const out = walk(payload, undefined, 0) as Record<string, unknown> | null;
  if (out && typeof out === "object" && !Array.isArray(out)) {
    delete out.user;
    const request = out.request;
    if (request && typeof request === "object") delete (request as Record<string, unknown>).data;
  }
  return out as T;
}
