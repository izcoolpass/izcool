/**
 * Enforced, nonce-based Content Security Policy (SPECKS V07).
 * - scripts: only nonce'd scripts (+ what they load, via 'strict-dynamic'); 'unsafe-eval' only in dev.
 * - styles: nonce'd <style>; `style-src-attr 'unsafe-inline'` because SSR emits style="" attributes
 *   (react-aria positioning, progress widths). Attribute styles cannot execute script.
 * - images: self + blob/data (local previews) only. Photos and logos are served same-origin by
 *   /api/fotos and /api/logos (D90, D91); no third-party image origin is allowed (INPUT-5).
 */
export interface CspOptions {
  nonce: string;
  isDev: boolean;
  reportUri?: string | undefined;
}

export function buildCsp({ nonce, isDev, reportUri }: CspOptions): string {
  const directives: Array<[string, string]> = [
    ["default-src", "'self'"],
    ["script-src", `'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`],
    ["style-src", `'self' 'nonce-${nonce}'`],
    ["style-src-attr", "'unsafe-inline'"],
    ["img-src", "'self' blob: data:"],
    ["font-src", "'self'"],
    ["connect-src", `'self'${isDev ? " ws:" : ""}`],
    ["worker-src", "'self'"],
    ["manifest-src", "'self'"],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", "'self'"],
    ["frame-ancestors", "'none'"],
  ];
  if (!isDev) directives.push(["upgrade-insecure-requests", ""]);
  if (reportUri) directives.push(["report-uri", reportUri]);

  return directives.map(([k, v]) => (v ? `${k} ${v}` : k)).join("; ");
}

export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString("base64");
}
