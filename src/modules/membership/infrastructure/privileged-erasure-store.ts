import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import type { ErasureStore } from "../application/ports";
import { eraseMemberSql, erasureRefusal, retentionCandidatesSql } from "./erasure-sql";

/**
 * Erasure crosses every school and deletes rows no session may delete, so it runs on the privileged
 * connection. Authorization (super admin, or the scheduled job) happened in the use case, and the
 * function re-checks the actor; the actor is recorded as the audit author and in the tombstone.
 */
export const erasureStore: ErasureStore = {
  candidates(limit) {
    return withSystemTransaction({ actorAccountId: null, purpose: "retention: candidates" }, (tx) => retentionCandidatesSql(executorOf(tx), limit));
  },

  async erase(target, reason, justification, actor) {
    try {
      return await withSystemTransaction(
        { actorAccountId: actor?.accountId ?? null, requestIp: actor?.requestIp ?? undefined, purpose: `member erasure (${reason})` },
        (tx) => eraseMemberSql(executorOf(tx), target, reason, justification, actor?.accountId ?? null),
      );
    } catch (error) {
      const refusal = erasureRefusal(error);
      if (refusal) return refusal;
      throw error;
    }
  },
};
