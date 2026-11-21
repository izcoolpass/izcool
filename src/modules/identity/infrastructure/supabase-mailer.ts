import "server-only";
import { createClient } from "@supabase/supabase-js";
import { serverEnv } from "@/shared/infrastructure/env";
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
 * EmailSender seam (plan §6): today Supabase Auth sends the emails with the templates in
 * supabase/templates (links go to /auth/confirm with a token_hash). The Resend adapter replaces
 * this file only. Failures are logged, never surfaced — responses must not reveal accounts.
 */
export const supabaseMailer: AuthMailer = {
  async changePasswordWithCurrent(email, current, next) {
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
    const { error } = await statelessClient().auth.resetPasswordForEmail(email, { redirectTo: `${serverEnv().NEXT_PUBLIC_SITE_URL}/redefinir-senha` });
    if (error) log.warn("recovery email not sent", { code: error.code ?? "unknown", status: error.status });
  },

  async sendLoginLink(email) {
    const { error } = await statelessClient().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${serverEnv().NEXT_PUBLIC_SITE_URL}/ativar/concluir` },
    });
    if (error) log.warn("login link not sent", { code: error.code ?? "unknown", status: error.status });
  },
};
