import "server-only";
import { cookies } from "next/headers";
import { serverEnv } from "@/shared/infrastructure/env";
import { log } from "@/shared/infrastructure/logger";
import { SESSION_ONLY_COOKIE, secureCookies } from "@/shared/infrastructure/supabase/cookie-policy";
import { authClient } from "@/shared/infrastructure/supabase/server-auth";
import type { AuthClaims, AuthSession, EmailLinkType } from "../application/ports";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Verified claims of the current request (signature checked by getClaims — never getSession). */
export async function readClaims(): Promise<AuthClaims | null> {
  const client = await authClient();
  const { data, error } = await client.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims || typeof claims.sub !== "string" || !UUID.test(claims.sub)) return null;
  const sessionId = typeof claims.session_id === "string" && UUID.test(claims.session_id) ? claims.session_id : null;
  if (!sessionId) return null;
  return { accountId: claims.sub, sessionId, aal: String(claims.aal ?? "aal1"), amr: claims.amr };
}

/** Remembers "Lembrar acesso" for token refreshes: marker present ⇒ auth cookies without expiry. */
async function rememberChoice(sessionOnly: boolean): Promise<void> {
  const store = await cookies();
  if (!sessionOnly) {
    store.delete(SESSION_ONLY_COOKIE);
    return;
  }
  store.set(SESSION_ONLY_COOKIE, "1", { path: "/", httpOnly: true, sameSite: "lax", secure: secureCookies(serverEnv().NEXT_PUBLIC_SITE_URL) });
}

export const supabaseSession: AuthSession = {
  claims: readClaims,

  async signInWithPassword(email, password, { sessionOnly }) {
    const client = await authClient({ sessionOnly });
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error?.status === 429) return "throttled";
    if (error || !data.session) return "invalid";
    await rememberChoice(sessionOnly);
    return "ok";
  },

  async verifyEmailLink(tokenHash, type: EmailLinkType) {
    const client = await authClient();
    const { data, error } = await client.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) {
      log.info("email link rejected", { type, code: error.code ?? "unknown" });
      return null;
    }
    const user = data.user?.email ? { id: data.user.id, email: data.user.email } : null;
    return { user, sessionIssued: Boolean(data.session) };
  },

  async updatePassword(password) {
    const client = await authClient();
    const { error } = await client.auth.updateUser({ password });
    if (error) log.info("password update rejected", { code: error.code ?? "unknown" });
    return error ? "rejected" : "ok";
  },

  async signOut(scope) {
    const client = await authClient();
    const { error } = await client.auth.signOut({ scope });
    if (error) log.warn("sign-out failed", { scope, code: error.code ?? "unknown" });
    if (scope === "local") (await cookies()).delete(SESSION_ONLY_COOKIE);
  },
};
