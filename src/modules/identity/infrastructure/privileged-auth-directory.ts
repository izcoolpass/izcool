import "server-only";
import { serverEnv } from "@/shared/infrastructure/env";
import { log } from "@/shared/infrastructure/logger";
import { authAdmin } from "@/shared/infrastructure/supabase/privileged-admin";
import type { AuthDirectory } from "../application/ports";

export const privilegedAuthDirectory: AuthDirectory = {
  async invite(email, fullName) {
    const { data, error } = await authAdmin().inviteUserByEmail(email, {
      data: { full_name: fullName },
      redirectTo: `${serverEnv().NEXT_PUBLIC_SITE_URL}/convite`,
    });
    if (error) {
      if (error.status === 422 || error.code === "email_exists" || error.code === "user_already_exists") return { status: "exists" };
      log.error("invite failed", { code: error.code ?? "unknown", status: error.status });
      return { status: "failed" };
    }
    return data.user ? { status: "invited", userId: data.user.id } : { status: "failed" };
  },

  async setEmail(userId, email) {
    const { error } = await authAdmin().updateUserById(userId, { email, email_confirm: true });
    if (error) log.error("auth e-mail revert failed", { code: error.code ?? "unknown", status: error.status });
    return !error;
  },
};
