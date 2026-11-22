import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isDemoMode, serverEnv } from "@/shared/infrastructure/env";
import { log } from "@/shared/infrastructure/logger";
import type { AuthMailer } from "../application/ports";

/** A cookie-less client: its sign-ins never touch the caller's session. */
function statelessClient() {
  const env = serverEnv();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: "implicit" },
  });
}

/**
 * Re-authentication for sensitive operator actions (D117): checks `password` against `email` on a
 * throwaway client and drops that session right away; the caller's own session is never touched.
 */
export async function confirmPassword(email: string, password: string): Promise<"ok" | "wrong" | "rate_limited"> {
  const client = statelessClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error?.status === 429 || error?.code === "over_request_rate_limit") return "rate_limited";
  if (error || !data.session) return "wrong";
  const { error: signOutError } = await client.auth.signOut({ scope: "local" });
  // The password was right: a throwaway session that could not be closed is only logged (codes only); it expires by itself.
  if (signOutError) log.warn("re-authentication session not closed", { code: signOutError.code ?? "unknown", status: signOutError.status });
  return "ok";
}

/**
 * EmailSender seam (plan §6): today Supabase Auth sends the emails with the templates in
 * supabase/templates (links go to /auth/confirm with a token_hash). The Resend adapter replaces
 * this file only. Failures are logged, never surfaced — responses must not reveal accounts.
 */
export const supabaseMailer: AuthMailer = {
  async changePasswordWithCurrent(email, current, next) {
    if (isDemoMode()) return "rejected"; // D121 (the use case already refuses; defense in depth)
    const client = statelessClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password: current });
    if (error || !data.session) return "wrong_current";
    const { error: updateError } = await client.auth.updateUser({ password: next });
    if (updateError) log.info("password change rejected", { code: updateError.code ?? "unknown" });
    // Drop the throwaway session server-side right away.
    await client.auth.signOut({ scope: "local" });
    return updateError ? "rejected" : "ok";
  },

  async requestEmailChange(email, current, next) {
    if (isDemoMode()) return "failed"; // D121: no Auth mail leaves the demo
    const client = statelessClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password: current });
    if (error?.status === 429 || error?.code === "over_request_rate_limit") return "rate_limited";
    if (error || !data.session) return "wrong_current";
    const { error: updateError } = await client.auth.updateUser({ email: next }, { emailRedirectTo: `${serverEnv().NEXT_PUBLIC_SITE_URL}/auth/confirm` });
    if (updateError) log.info("email change rejected", { code: updateError.code ?? "unknown", status: updateError.status });
    // Drop the throwaway session server-side right away.
    await client.auth.signOut({ scope: "local" });
    if (!updateError) return "ok";
    if (updateError.status === 429 || updateError.code === "over_email_send_rate_limit" || updateError.code === "over_request_rate_limit") return "rate_limited";
    if (updateError.code === "email_exists" || updateError.code === "user_already_exists") return "exists";
    if (updateError.code === "email_address_invalid") return "invalid";
    return "failed";
  },

  async sendRecovery(email) {
    if (isDemoMode()) return; // D121
    const { error } = await statelessClient().auth.resetPasswordForEmail(email, { redirectTo: `${serverEnv().NEXT_PUBLIC_SITE_URL}/redefinir-senha` });
    if (error) log.warn("recovery email not sent", { code: error.code ?? "unknown", status: error.status });
  },

  async sendLoginLink(email) {
    if (isDemoMode()) return; // D121
    const { error } = await statelessClient().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${serverEnv().NEXT_PUBLIC_SITE_URL}/ativar/concluir` },
    });
    if (error) log.warn("login link not sent", { code: error.code ?? "unknown", status: error.status });
  },
};
