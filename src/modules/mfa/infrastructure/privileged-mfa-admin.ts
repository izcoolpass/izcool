import "server-only";
import { log } from "@/shared/infrastructure/logger";
import { authAdmin } from "@/shared/infrastructure/supabase/privileged-admin";
import type { MfaAdminAuth } from "../application/ports";

export const privilegedMfaAdmin: MfaAdminAuth = {
  async deleteAllFactors(accountId) {
    const admin = authAdmin();
    const { data, error } = await admin.mfa.listFactors({ userId: accountId });
    if (error || !data) {
      log.error("mfa: admin factor listing failed", { code: error?.code ?? "unknown", status: error?.status });
      return false;
    }
    for (const factor of data.factors) {
      const deleted = await admin.mfa.deleteFactor({ id: factor.id, userId: accountId });
      if (deleted.error) {
        log.error("mfa: admin factor removal failed", { code: deleted.error.code ?? "unknown", status: deleted.error.status });
        return false;
      }
    }
    return true;
  },
};
