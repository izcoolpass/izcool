import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { serverEnv } from "../env";
import { SESSION_ONLY_COOKIE, hardenAuthCookie, secureCookies } from "./cookie-policy";

/**
 * Supabase Auth client bound to the request's cookies — used ONLY for Auth (sign-in, OTP exchange,
 * password update, sign-out). Data never goes through supabase-js: the `app` schema is not exposed
 * (D63). There is no browser client anywhere (V02).
 *
 * `sessionOnly` forces a browser-session cookie for this response (login with "Lembrar acesso" off);
 * otherwise the marker cookie decides, so token refreshes keep the user's choice.
 */
export async function authClient(options: { sessionOnly?: boolean } = {}): Promise<SupabaseClient> {
  const env = serverEnv();
  const store = await cookies();
  const sessionOnly = options.sessionOnly ?? store.has(SESSION_ONLY_COOKIE);
  const secure = secureCookies(env.NEXT_PUBLIC_SITE_URL);

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options: proposed } of list) {
            store.set(name, value, hardenAuthCookie(proposed, { sessionOnly, secure }));
          }
        } catch {
          // Server Components cannot write cookies; the proxy refreshes the session on the next request.
        }
      },
    },
    // Email links carry `token_hash` to /auth/confirm (templates in supabase/templates), so no PKCE
    // verifier cookie is needed; "implicit" keeps supabase-js from writing one.
    auth: { flowType: "implicit", detectSessionInUrl: false, persistSession: true, autoRefreshToken: false },
  });
}
