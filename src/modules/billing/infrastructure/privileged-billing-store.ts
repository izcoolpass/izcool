import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction, type SystemContext } from "@/shared/infrastructure/db/privileged";
import { log } from "@/shared/infrastructure/logger";
import type { BillingActor, BillingStore, PublicPricing } from "../application/ports";
import { createPlanSql, financeSql, planSql, plansSql, pricesSql, publicPricingSql, savePricesSql, updatePlanSql } from "./billing-sql";

/**
 * Plans and platform prices run on the privileged connection: `platform_prices` has no session policy and
 * sessions cannot write `plans`. Super admin is decided by the use case and re-checked inside every write
 * transaction. The anonymous public read selects public fields only.
 */
const read = (purpose: string): SystemContext => ({ actorAccountId: null, purpose });
const write = (actor: BillingActor, purpose: string): SystemContext => ({ actorAccountId: actor.accountId, requestIp: actor.requestIp ?? undefined, purpose });

const HIDDEN: PublicPricing = { show: false, plans: [], dependentPack: null };

export const privilegedBillingStore: BillingStore = {
  plans: () => withSystemTransaction(read("billing: list plans"), (tx) => plansSql(executorOf(tx))),
  plan: (id) => withSystemTransaction(read("billing: one plan"), (tx) => planSql(executorOf(tx), id)),
  prices: () => withSystemTransaction(read("billing: platform prices"), (tx) => pricesSql(executorOf(tx))),
  finance: () => withSystemTransaction(read("billing: finance summary"), (tx) => financeSql(executorOf(tx))),
  // A failed read hides the pricing section instead of breaking the marketing page.
  publicPricing: () =>
    withSystemTransaction(read("billing: public pricing"), (tx) => publicPricingSql(executorOf(tx))).catch((error: unknown) => {
      log.error("public pricing unavailable", undefined, error);
      return HIDDEN;
    }),
  createPlan: (actor, id, data) => withSystemTransaction(write(actor, "billing: create plan"), (tx) => createPlanSql(executorOf(tx), actor, id, data)),
  updatePlan: (actor, id, data) => withSystemTransaction(write(actor, "billing: update plan"), (tx) => updatePlanSql(executorOf(tx), actor, id, data)),
  savePrices: (actor, data) => withSystemTransaction(write(actor, "billing: save platform prices"), (tx) => savePricesSql(executorOf(tx), actor, data)),
};
