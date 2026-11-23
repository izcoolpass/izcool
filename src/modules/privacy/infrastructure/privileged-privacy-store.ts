import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction, type SystemContext } from "@/shared/infrastructure/db/privileged";
import type { LegalDocType } from "../domain/documents";
import type { DocumentVersion, PrivacyActor, PrivacyStore } from "../application/ports";
import { draftSql, draftTypesSql, effectiveSql, scheduledSql, versionSql, versionsSql } from "./legal-sql";
import { acceptSql, cancelScheduledSql, discardDraftSql, pendingSql, publishSql, saveDraftSql } from "./legal-write-sql";

/**
 * Legal documents run on the privileged connection: sessions can only read `legal_documents` and have
 * no access to drafts. Authorization (super admin, or the session's own account id) is decided by the
 * use case before any call here; the admin mutations re-check it inside the transaction.
 */
const read = (purpose: string): SystemContext => ({ actorAccountId: null, purpose });
const write = (actor: PrivacyActor, purpose: string): SystemContext => ({ actorAccountId: actor.accountId, requestIp: actor.requestIp ?? undefined, purpose });

export const privilegedPrivacyStore: PrivacyStore = {
  effective: (types, at) => withSystemTransaction(read("legal: effective documents"), (tx) => effectiveSql(executorOf(tx), types, at)),
  publicTerms: (types) =>
    withSystemTransaction(read("legal: public terms"), async (tx) => {
      const db = executorOf(tx);
      const effective = await effectiveSql(db, types, null);
      const scheduled: Partial<Record<LegalDocType, DocumentVersion>> = {};
      for (const type of types) {
        const next = await scheduledSql(db, type);
        if (next) scheduled[type] = next;
      }
      return { effective, scheduled };
    }),
  version: (type, version) => withSystemTransaction(read("legal: one version"), (tx) => versionSql(executorOf(tx), type, version)),
  versions: (types) => withSystemTransaction(read("legal: version history"), (tx) => versionsSql(executorOf(tx), types)),
  scheduled: (type) => withSystemTransaction(read("legal: scheduled version"), (tx) => scheduledSql(executorOf(tx), type)),
  draft: (type) => withSystemTransaction(read("legal: draft"), (tx) => draftSql(executorOf(tx), type)),
  draftTypes: () => withSystemTransaction(read("legal: drafts present"), (tx) => draftTypesSql(executorOf(tx))),

  saveDraft: (actor, draft) => withSystemTransaction(write(actor, "legal: save draft"), (tx) => saveDraftSql(executorOf(tx), actor, draft)),
  discardDraft: (actor, type) => withSystemTransaction(write(actor, "legal: discard draft"), (tx) => discardDraftSql(executorOf(tx), actor, type)),
  publish: (actor, plan) => withSystemTransaction(write(actor, "legal: publish version"), (tx) => publishSql(executorOf(tx), actor, plan)),
  cancelScheduled: (actor, type, version) =>
    withSystemTransaction(write(actor, "legal: cancel schedule"), (tx) => cancelScheduledSql(executorOf(tx), actor, type, version)),

  pending: (accountId) => withSystemTransaction(read("legal: pending acceptances"), (tx) => pendingSql(executorOf(tx), accountId)),
  accept: (accountId, items, request) =>
    withSystemTransaction({ actorAccountId: accountId, requestIp: request.ip ?? undefined, purpose: "legal: accept documents" }, (tx) =>
      acceptSql(executorOf(tx), accountId, items, request),
    ),
};
