import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import type { MfaStore } from "../application/ports";
import { consumeCodeSql, replaceCodesSql, revokeCodesSql, unusedCodeCountSql } from "./mfa-sql";

/**
 * The recovery codes live in `app.mfa_recovery_codes`, which sessions cannot touch (no policy, no grant),
 * so every method runs on the privileged connection. Each one is ONE transaction; the audit row is
 * written inside it, with the admin as actor (V14).
 */
export const privilegedMfaStore: MfaStore = {
  unusedCodeCount: (accountId) =>
    withSystemTransaction({ actorAccountId: accountId, purpose: "mfa: count recovery codes" }, (tx) => unusedCodeCountSql(executorOf(tx), accountId)),

  enable: (accountId, digests, ip) =>
    withSystemTransaction({ actorAccountId: accountId, requestIp: ip ?? undefined, purpose: "mfa: enable and store recovery codes" }, (tx) =>
      replaceCodesSql(executorOf(tx), accountId, digests, "account.mfa_enabled"),
    ),

  regenerate: (accountId, digests, ip) =>
    withSystemTransaction({ actorAccountId: accountId, requestIp: ip ?? undefined, purpose: "mfa: replace recovery codes" }, (tx) =>
      replaceCodesSql(executorOf(tx), accountId, digests, "account.mfa_codes_regenerated"),
    ),

  consumeRecoveryCode: (accountId, digest) =>
    withSystemTransaction({ actorAccountId: accountId, purpose: "mfa: spend a recovery code" }, (tx) => consumeCodeSql(executorOf(tx), accountId, digest)),

  revokeRecoveryCodes: (accountId, ip, keepSessionId) =>
    withSystemTransaction({ actorAccountId: accountId, requestIp: ip ?? undefined, purpose: "mfa: revoke recovery codes after recovery" }, (tx) =>
      revokeCodesSql(executorOf(tx), accountId, keepSessionId),
    ),
};
