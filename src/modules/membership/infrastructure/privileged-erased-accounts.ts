import "server-only";
import { log } from "@/shared/infrastructure/logger";
import { authAdmin } from "@/shared/infrastructure/supabase/privileged-admin";
import type { ErasedAccounts } from "../application/ports";

/**
 * Deletes the Auth user of someone erased (D100). `app.accounts` follows by cascade, so the name
 * and e-mail go with it. A user that is already gone counts as done; any other failure is counted
 * for the report and logged without the id's owner.
 */
export const erasedAccounts: ErasedAccounts = {
  async remove(accountIds) {
    let failed = 0;
    for (const id of accountIds) {
      const { error } = await authAdmin().deleteUser(id);
      if (error && error.status !== 404) {
        failed += 1;
        log.warn("erased account left in Auth", { reason: error.message });
      }
    }
    return failed;
  },
};
