import "server-only";
import { sql } from "drizzle-orm";
import type { HistoryRecord } from "@/shared/domain/change-history";
import { withUserTransaction, type SessionIdentity } from "./session";

type Row = {
  entry_id: string; occurred_at: string; action: string; actor_name: string | null;
  before_value: Record<string, unknown> | null; after_value: Record<string, unknown> | null; reason: string | null;
};

/**
 * D133 — the last 20 audit rows of one entity for the given actions, newest first, with the author's
 * name (never an e-mail, an IP or a CPF). Runs as the viewer's own session: `audit_logs_read` and
 * `accounts_read` decide what is visible, so only the super admin gets rows for a school or a store.
 */
export async function auditHistory(viewer: SessionIdentity, entity: "school" | "partner", entityId: string, actions: readonly string[]): Promise<HistoryRecord[]> {
  const rows = await withUserTransaction(viewer, (tx) =>
    tx.execute<Row>(sql`
      select l.id as entry_id, l.created_at::text as occurred_at, l.action, a.full_name as actor_name,
             l.before as before_value, l.after as after_value, l.justification as reason
        from app.audit_logs l
        left join app.accounts a on a.id = l.actor_account_id
       where l.entity = ${entity} and l.entity_id = ${entityId}::uuid and l.action in (${sql.join(actions.map((a) => sql`${a}`), sql`, `)})
       order by l.created_at desc, l.seq desc
       limit 20`),
  );
  return rows.map((r) => ({ id: r.entry_id, at: r.occurred_at, action: r.action, actorName: r.actor_name, before: r.before_value, after: r.after_value, reason: r.reason }));
}
