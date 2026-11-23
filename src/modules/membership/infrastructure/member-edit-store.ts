import "server-only";
import { sql } from "drizzle-orm";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import type { MemberEditHistory, MemberEditStore } from "../application/edit-ports";
import { toEditEntry, type EditHistoryRecord } from "../domain/member-edit";
import { editMemberSql } from "./member-edit-sql";
import { membershipErrorOf } from "./member-sql";

const identity = (actor: { accountId: string; requestIp: string | null }) => ({ accountId: actor.accountId, requestIp: actor.requestIp ?? undefined });

/** Both the school and the super admin run as their own session: RLS decides which cards each may touch. */
export const memberEditStore: MemberEditStore = {
  async edit(request, decide, actor) {
    try {
      return await withUserTransaction(identity(actor), (tx) => editMemberSql(executorOf(tx), request, decide));
    } catch (error) {
      const outcome = membershipErrorOf(error);
      if (outcome && typeof outcome === "object") return outcome;
      throw error;
    }
  },
};

type HistoryRow = {
  entry_id: string; occurred_at: string; action: string; actor_name: string | null; actor_role: string | null;
  before_value: Record<string, unknown> | null; after_value: Record<string, unknown> | null; reason: string | null;
};

/** `app.member_edit_history` checks the caller manages the member's school itself; one query, no per-row lookups. */
export const memberEditHistory: MemberEditHistory = {
  async forMember(viewer, memberId) {
    const rows = await withUserTransaction(viewer, (tx) =>
      tx.execute<HistoryRow>(sql`select entry_id, occurred_at::text as occurred_at, action, actor_name, actor_role, before_value, after_value, reason
        from app.member_edit_history(${memberId}::uuid)`),
    );
    return rows.map((r) => toEditEntry({
      id: r.entry_id, at: r.occurred_at, action: r.action, actorName: r.actor_name, actorRole: r.actor_role, before: r.before_value, after: r.after_value, reason: r.reason,
    } satisfies EditHistoryRecord));
  },
};
