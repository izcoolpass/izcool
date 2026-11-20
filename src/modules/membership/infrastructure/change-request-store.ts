import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import type { ChangeRequestStore } from "../application/ports";
import { approveChangeRequestSql, insertChangeRequestSql, rejectChangeRequestSql, revealRequestedCpfSql } from "./change-request-sql";
import { pgErrorOf } from "./member-sql";

const identity = (actor: { accountId: string; requestIp: string | null }) => ({ accountId: actor.accountId, requestIp: actor.requestIp ?? undefined });

/** Both sides run as the caller's own session — no privileged connection. */
export const changeRequestStore: ChangeRequestStore = {
  async create(self, field, sealedValue) {
    try {
      await withUserTransaction(identity(self), (tx) => insertChangeRequestSql(executorOf(tx), self, field, sealedValue));
      return "ok";
    } catch (error) {
      const e = pgErrorOf(error);
      if (e.code === "23505" && e.constraint_name === "change_requests_one_pending_per_field") return "field_pending";
      if (e.code === "P0001" && e.hint === "card_inactive") return "card_inactive";
      // RLS: not this account's card, or the account is not active.
      if (e.code === "42501") return "forbidden";
      throw error;
    }
  },

  async approve(schoolId, requestId, actor, correction) {
    try {
      return await withUserTransaction(identity(actor), (tx) => approveChangeRequestSql(executorOf(tx), schoolId, requestId, correction));
    } catch (error) {
      const e = pgErrorOf(error);
      if (e.code === "23505" && e.constraint_name === "members_school_cpf_key") return "cpf_taken";
      throw error;
    }
  },

  async revealRequestedCpf(schoolId, requestId, actor) {
    return withUserTransaction(identity(actor), (tx) => revealRequestedCpfSql(executorOf(tx), schoolId, requestId));
  },

  async reject(schoolId, requestId, reason, actor) {
    return withUserTransaction(identity(actor), (tx) => rejectChangeRequestSql(executorOf(tx), schoolId, requestId, reason));
  },
};
