import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import type { BrandActor, BrandStore } from "../application/ports";
import { clearIconSql, listIconsSql, setIconSql } from "./brand-sql";

/**
 * Icons run on the privileged connection: sessions have no access to `brand_icons`. The use case decides
 * super admin before any call here; the mutations re-check it inside the transaction.
 */
const write = (actor: BrandActor, purpose: string) => ({ actorAccountId: actor.accountId, requestIp: actor.requestIp ?? undefined, purpose });

export const privilegedBrandStore: BrandStore = {
  list: () => withSystemTransaction({ actorAccountId: null, purpose: "brand: list icons" }, (tx) => listIconsSql(executorOf(tx))),
  set: (actor, slot, prefix, upload) =>
    withSystemTransaction(write(actor, "brand: set icon"), async (tx) => {
      const outcome = await setIconSql(executorOf(tx), actor, slot, prefix);
      if (outcome.kind === "ok") await upload();
      return outcome;
    }),
  clear: (actor, slot) => withSystemTransaction(write(actor, "brand: reset icon"), (tx) => clearIconSql(executorOf(tx), actor, slot)),
};
