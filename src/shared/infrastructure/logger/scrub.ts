/**
 * PII scrubber for every log line and security-event message (V13). Deliberately greedy: a false
 * positive costs a redacted number in a log, a false negative leaks a CPF.
 */
const RULES: ReadonlyArray<readonly [RegExp, string]> = [
  // JWTs and bearer tokens.
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "[token]"],
  [/\b(bearer|token|secret|password|senha|apikey|api_key)(["'\s:=]+)[^\s"',;&]+/gi, "$1$2[redacted]"],
  // Emails.
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]"],
  // CPF with or without mask, and CNPJ.
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[cpf]"],
  [/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, "[cnpj]"],
  // Phone numbers (E.164 or Brazilian formats).
  [/\+?\b55\s?\(?\d{2}\)?\s?9?\d{4}-?\d{4}\b/g, "[phone]"],
  [/\(\d{2}\)\s?9?\d{4}-?\d{4}/g, "[phone]"],
];

export function scrub(text: string): string {
  let out = text;
  for (const [pattern, replacement] of RULES) out = out.replace(pattern, replacement);
  return out;
}

/** Scrubs every string inside a JSON-like value (keys are kept). Depth-limited. */
export function scrubDeep(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrub(value);
  if (depth > 6 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => scrubDeep(item, depth + 1));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubDeep(v, depth + 1)]));
}
