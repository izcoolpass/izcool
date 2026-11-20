/**
 * An internal path that is safe to redirect to, or null. "//evil.com", "/\evil.com" and absolute
 * URLs are valid for browsers and become open redirects; control characters break headers.
 * (Kept from v2 — Blueprint §2.4 "small, correct, tested".)
 */
export function safeReturnPath(value: string | null | undefined): string | null {
  if (!value || value.length > 300) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  if ([...value].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)) return null;
  return value;
}

/** The pathname alone. Logs and events keep no query string: it can carry what the user typed (INPUT-2). */
export function withoutQuery(path: string): string {
  const cut = path.search(/[?#]/);
  return cut === -1 ? path : path.slice(0, cut);
}
