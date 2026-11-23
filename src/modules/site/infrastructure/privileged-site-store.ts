import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import type { SiteActor, SiteStore } from "../application/site-ports";
import { readSiteSql, saveContentSql, setImageSql } from "./site-sql";

/**
 * The site document runs on the privileged connection: sessions have no access to `site_settings`. The use case
 * decides super admin before any call here; the mutations re-check it inside the transaction.
 */
const write = (actor: SiteActor, purpose: string) => ({ actorAccountId: actor.accountId, requestIp: actor.requestIp ?? undefined, purpose });

export const privilegedSiteStore: SiteStore = {
  read: () => withSystemTransaction({ actorAccountId: null, purpose: "site: read settings" }, (tx) => readSiteSql(executorOf(tx))),
  saveContent: (actor, revision, patch) => withSystemTransaction(write(actor, "site: save content"), (tx) => saveContentSql(executorOf(tx), actor, revision, patch)),
  setImage: (actor, key, image, upload) =>
    withSystemTransaction(write(actor, "site: set image"), async (tx) => {
      const outcome = await setImageSql(executorOf(tx), actor, key, image);
      if (outcome.kind === "ok") await upload();
      return outcome;
    }),
};
