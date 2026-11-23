import "server-only";
import { digest } from "@/shared/infrastructure/crypto/pii";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { serverEnv } from "@/shared/infrastructure/env";
import type { StoreActor, SupportStore } from "../application/ports";
import { changeEmailSql, recordPasswordResetSql, resendInviteSql, setStatusSql, signOutEverywhereSql, unlockAttemptsSql } from "./support-commands";
import { accountDetailSql, listAccountsSql, emailTakenSql, partnerIdsSql, recentLoginIpsSql, searchAccountsSql, targetSql } from "./support-queries";

/**
 * Support tools run on the privileged connection (they touch Auth tables and other people's rows).
 * Authorization — super admin, reason, password — happened in the use case before any call here; the
 * admin is recorded as the audit author through the transaction's jwt sub.
 */
const read = (purpose: string) => ({ actorAccountId: null, purpose });
const write = (actor: StoreActor, purpose: string) => ({ actorAccountId: actor.accountId, requestIp: actor.requestIp ?? undefined, purpose });

/** Same digest the limiter stores (`bucket NUL key`, trimmed and lowercased): the table never holds a raw key. */
function rateKeyDigest(bucket: string, key: string): string {
  return digest(`${bucket}\u0000${key.trim().toLowerCase()}`, serverEnv().PII_HMAC_KEY, "rate_limit");
}

export const privilegedSupportStore: SupportStore = {
  search: (query) => withSystemTransaction(read("support: account search"), (tx) => searchAccountsSql(executorOf(tx), query)),
  list: (filter, page) => withSystemTransaction(read("support: account list"), (tx) => listAccountsSql(executorOf(tx), filter, page)),
  detail: (accountId) => withSystemTransaction(read("support: account detail"), (tx) => accountDetailSql(executorOf(tx), accountId)),
  target: (accountId) => withSystemTransaction(read("support: action target"), (tx) => targetSql(executorOf(tx), accountId)),
  emailTaken: (email, exceptAccountId) => withSystemTransaction(read("support: email pre-check"), (tx) => emailTakenSql(executorOf(tx), email, exceptAccountId)),
  partnerIdsOf: (accountId) => withSystemTransaction(read("support: partner scope"), (tx) => partnerIdsSql(executorOf(tx), accountId)),
  recentLoginIps: (tag) => withSystemTransaction(read("support: recent login ips"), (tx) => recentLoginIpsSql(executorOf(tx), tag)),

  recordPasswordReset: (accountId, reason, actor) =>
    withSystemTransaction(write(actor, "support: password reset audit"), (tx) => recordPasswordResetSql(executorOf(tx), accountId, reason)),
  signOutEverywhere: (accountId, reason, actor) =>
    withSystemTransaction(write(actor, "support: sign out everywhere"), (tx) => signOutEverywhereSql(executorOf(tx), accountId, reason)),
  changeEmail: (accountId, email, reason, actor) =>
    withSystemTransaction(write(actor, "support: assisted email change"), (tx) => changeEmailSql(executorOf(tx), accountId, email, reason)),
  setStatus: (accountId, status, reason, actor) =>
    withSystemTransaction(write(actor, "support: account status"), (tx) => setStatusSql(executorOf(tx), accountId, status, reason)),
  resendInvite: (accountId, reason, actor) =>
    withSystemTransaction(write(actor, "support: resend invite"), (tx) => resendInviteSql(executorOf(tx), accountId, reason)),
  unlockAttempts: (accountId, plan, reason, actor) =>
    withSystemTransaction(write(actor, "support: unlock attempts"), (tx) =>
      unlockAttemptsSql(
        executorOf(tx),
        accountId,
        plan.keys.map((k) => ({ bucket: k.bucket, keyDigest: rateKeyDigest(k.bucket, k.key) })),
        plan.partnerIds,
        reason,
      ),
    ),
};
