import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import type { BenefitStore, Refused } from "../application/ports";
import { createBenefitSql, reviewBenefitSql, setBenefitStatusSql, updateBenefitSql } from "./benefit-sql";
import { refusalOf } from "./pg-errors";

const identity = (actor: { accountId: string; requestIp: string | null }) => ({ accountId: actor.accountId, requestIp: actor.requestIp ?? undefined });

/** A rule the guard trigger raised becomes a refusal the use case words; anything else is re-thrown. */
async function refusable<T>(work: () => Promise<T>): Promise<T | Refused> {
  try {
    return await work();
  } catch (error) {
    const refused = refusalOf(error);
    if (refused) return refused;
    throw error;
  }
}

/** Every write runs as the caller's own session, so RLS and the guard trigger stand under the use case. */
export const benefitStore: BenefitStore = {
  create: (owner, input) => refusable(() => withUserTransaction(identity(owner), (tx) => createBenefitSql(executorOf(tx), owner.partnerId, input))),
  update: (owner, id, input) => refusable(() => withUserTransaction(identity(owner), (tx) => updateBenefitSql(executorOf(tx), owner.partnerId, id, input))),
  setStatus: (owner, id, status) => withUserTransaction(identity(owner), (tx) => setBenefitStatusSql(executorOf(tx), owner.partnerId, id, status)),
  review: (moderator, id, decision, note) => withUserTransaction(identity(moderator), (tx) => reviewBenefitSql(executorOf(tx), moderator.schoolId, id, decision, note)),
};
