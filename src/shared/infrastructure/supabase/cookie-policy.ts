/** Marker cookie: the user unchecked "Lembrar acesso", so auth cookies must die with the browser. */
export const SESSION_ONLY_COOKIE = "up_session_only";

/** Persistent session ceiling (V02: v2 kept tokens for 400 days). */
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export interface CookieWriteOptions {
  path?: string;
  domain?: string;
  maxAge?: number;
  expires?: Date;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none" | boolean;
}

/**
 * Rewrites whatever @supabase/ssr proposes (it forces httpOnly:false and 400 days) into our policy:
 * HttpOnly, Secure outside plain-http local dev, SameSite=Lax, 30 days — or no expiry at all for a
 * session-only login. Never a `domain` (D119): cookies stay host-only so the app and admin addresses keep separate sessions. Deletions (maxAge 0) are kept as deletions.
 */
export function hardenAuthCookie(options: CookieWriteOptions, { sessionOnly, secure }: { sessionOnly: boolean; secure: boolean }): CookieWriteOptions {
  const deleting = options.maxAge === 0 || (options.expires !== undefined && options.expires.getTime() <= Date.now());
  const base: CookieWriteOptions = { path: options.path ?? "/", httpOnly: true, secure, sameSite: "lax" };
  if (deleting) return { ...base, maxAge: 0 };
  return sessionOnly ? base : { ...base, maxAge: SESSION_MAX_AGE_SECONDS };
}

/** Secure cookies everywhere except a local http:// dev server (browsers drop Secure cookies there). */
export function secureCookies(siteUrl: string): boolean {
  return siteUrl.startsWith("https://");
}
