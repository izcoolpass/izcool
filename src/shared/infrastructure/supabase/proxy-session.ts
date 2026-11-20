import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import type { ServerEnv } from "../env";
import { SESSION_ONLY_COOKIE, hardenAuthCookie, secureCookies, type CookieWriteOptions } from "./cookie-policy";

const AUTH_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

/** Cheap presence check (no crypto): is there any Supabase auth cookie at all? */
export function hasAuthCookie(names: readonly string[]): boolean {
  return names.some((name) => AUTH_COOKIE.test(name));
}

export interface PendingCookie {
  name: string;
  value: string;
  options: CookieWriteOptions;
}

/**
 * Refreshes an expiring access token once per request, in the proxy (the only place that can
 * write cookies for Server Components). Refreshed values are written onto the REQUEST — so pages
 * rendered in this request already see them — and returned for the response, with our cookie
 * policy (HttpOnly, Secure, Lax, 30 days or session-only; V02).
 */
export async function refreshAuthCookies(request: NextRequest, env: ServerEnv): Promise<PendingCookie[]> {
  const pending: PendingCookie[] = [];
  const policy = { sessionOnly: request.cookies.has(SESSION_ONLY_COOKIE), secure: secureCookies(env.NEXT_PUBLIC_SITE_URL) };
  const client = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value, options } of list) {
          request.cookies.set(name, value);
          pending.push({ name, value, options: hardenAuthCookie(options, policy) });
        }
      },
    },
    auth: { flowType: "implicit", detectSessionInUrl: false, persistSession: true, autoRefreshToken: false },
  });
  await client.auth.getClaims();
  return pending;
}
