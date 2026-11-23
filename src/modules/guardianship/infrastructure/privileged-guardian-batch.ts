import "server-only";
import { after } from "next/server";
import { deliverOutbox } from "@/modules/identity";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { isDemoMode } from "@/shared/infrastructure/env";
import { log } from "@/shared/infrastructure/logger";
import type { GuardianImportPort } from "../application/import-ports";
import { loadGuardianFactsSql } from "./guardian-batch-sql";
import { privilegedGuardianAuthUsers } from "./privileged-guardian-store";

const AUTH_PARALLEL = 5;

/**
 * D135 — the guardian side of the student import. The reads run on the privileged connection because
 * a session cannot see other people's accounts; every statement is scoped to the school the use case
 * already authorized. Nothing here writes: the links are written inside the import transaction.
 */
export const guardianImportPort: GuardianImportPort = {
  facts: (schoolId, memberIds, emails, actorAccountId) =>
    withSystemTransaction({ actorAccountId, purpose: "guardian import: read links and accounts" }, (tx) => loadGuardianFactsSql(executorOf(tx), schoolId, memberIds, emails)),

  async ensureAccounts(accounts) {
    const ids = new Map<string, string>();
    for (let i = 0; i < accounts.length; i += AUTH_PARALLEL) {
      const batch = accounts.slice(i, i + AUTH_PARALLEL);
      const done = await Promise.all(batch.map((a) => privilegedGuardianAuthUsers.ensureUser(a.email, a.name)));
      batch.forEach((a, index) => {
        const id = done[index];
        if (id) ids.set(a.key, id);
      });
    }
    return ids;
  },

  // After the response is sent: staff never wait on the e-mail provider.
  deliverSoon: () => after(() => deliverOutbox(5, { newestFirst: true }).catch((e: unknown) => log.error("outbox kick failed", {}, e))),
  get demo() {
    return isDemoMode();
  },
};
