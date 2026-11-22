import "server-only";
import { confirmPassword, supabaseMailer } from "@/modules/identity";
import { log } from "@/shared/infrastructure/logger";
import { authAdmin } from "@/shared/infrastructure/supabase/privileged-admin";
import type { SupportAuth } from "../application/ports";

/** Supabase Auth side of the support tools. Failures log codes only, never an address. */
export const privilegedSupportAuth: SupportAuth = {
  confirmPassword,
  sendRecovery: (email) => supabaseMailer.sendRecovery(email),

  async setEmail(accountId, email) {
    const { error } = await authAdmin().updateUserById(accountId, { email, email_confirm: true });
    if (!error) return "ok";
    if (error.code === "email_exists" || error.code === "user_already_exists") return "taken";
    if (error.code === "email_address_invalid") return "invalid";
    log.error("support auth email not changed", { code: error.code ?? "unknown", status: error.status });
    return "error";
  },
};
