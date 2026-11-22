import "server-only";
import { sql } from "drizzle-orm";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { log } from "@/shared/infrastructure/logger";

const MAX_ATTEMPTS = 5;
const LEASE = "5 minutes";

export type OutboxOutcome = { kind: "sent" } | { kind: "retry"; error: string } | { kind: "failed"; error: string; code?: string };

/** What a handler gets besides the payload: the row id (idempotency) and, for invites, the account it points at. */
export interface OutboxRow {
  id: number;
  attempts: number;
  accountStatus: string | null;
  accountEmail: string | null;
}

export type OutboxHandler = (payload: unknown, row: OutboxRow) => Promise<OutboxOutcome>;

export interface OutboxOptions {
  limit?: number;
  /** Only these topics are leased (the alert kick leaves invites to the daily run). */
  topics?: readonly string[];
  /** Lease the newest due rows first: a kick right after an enqueue must reach THAT row, not an old backlog. */
  newestFirst?: boolean;
}

const UUID_RE = "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$";

/**
 * Delivers due outbox rows through `handlers` (topic -> handler). Rows are LEASED first (next attempt
 * pushed 5 min ahead, attempts + 1) in a short transaction, together with the invite's account status
 * and e-mail (no per-row query), so a crash mid-delivery never loses a row and two workers never send
 * the same one. Backoff: 2^attempts minutes; after 5 attempts the row is `dead`.
 */
export async function runOutbox(handlers: Readonly<Record<string, OutboxHandler>>, options: OutboxOptions = {}): Promise<{ sent: number; retried: number; failed: number }> {
  const { limit = 10, topics, newestFirst = false } = options;
  const topicFilter = topics && topics.length > 0 ? sql`and topic in (${sql.join(topics.map((t) => sql`${t}`), sql`, `)})` : sql``;
  const order = newestFirst ? sql`order by id desc` : sql`order by id`;
  const leased = await withSystemTransaction({ actorAccountId: null, purpose: "outbox: lease" }, (tx) =>
    tx.execute<{ id: number; topic: string; payload: unknown; attempts: number; account_status: string | null; account_email: string | null }>(sql`
      with leased as (
        update app.outbox o set next_attempt_at = now() + ${LEASE}::interval, attempts = o.attempts + 1
         where o.id in (select id from app.outbox where status = 'pending' and next_attempt_at <= now() ${topicFilter}
                         ${order} limit ${limit} for update skip locked)
        returning o.id, o.topic, o.payload, o.attempts)
      select l.id, l.topic, l.payload, l.attempts, a.status::text as account_status, a.email::text as account_email
        from leased l
        left join app.accounts a on l.topic = 'auth.invite'
         and a.id = case when l.payload->>'account_id' ~* ${UUID_RE} then (l.payload->>'account_id')::uuid end
       order by l.id`),
  );
  const tally = { sent: 0, retried: 0, failed: 0 };
  for (const row of leased) {
    const handler = handlers[row.topic];
    const context: OutboxRow = { id: row.id, attempts: row.attempts, accountStatus: row.account_status, accountEmail: row.account_email };
    const outcome: OutboxOutcome = handler
      ? await handler(row.payload, context).catch((e: unknown) => ({ kind: "retry" as const, error: String(e).slice(0, 200) }))
      : { kind: "failed", error: "tópico sem entregador" };
    const dead = outcome.kind === "retry" && row.attempts >= MAX_ATTEMPTS;
    await withSystemTransaction({ actorAccountId: null, purpose: "outbox: settle" }, (tx) =>
      outcome.kind === "sent"
        ? tx.execute(sql`update app.outbox set status = 'sent', processed_at = now(), last_error = null where id = ${row.id} and status = 'pending'`)
        : tx.execute(sql`update app.outbox set
              status = ${outcome.kind === "failed" ? "failed" : dead ? "dead" : "pending"}::app.outbox_status,
              last_error = ${(dead ? (row.topic === "auth.invite" ? "Não foi possível entregar depois de 5 tentativas. Confira o e-mail e use Reenviar convite." : "Não foi possível entregar depois de 5 tentativas.") : outcome.error).slice(0, 500)},
              next_attempt_at = now() + make_interval(mins => ${2 ** row.attempts}),
              processed_at = case when ${outcome.kind === "failed" || dead} then now() else null end
            where id = ${row.id} and status = 'pending'`),
    );
    if (outcome.kind === "sent") tally.sent += 1;
    else if (outcome.kind === "failed" || dead) tally.failed += 1;
    else tally.retried += 1;
    if (outcome.kind !== "sent") log.warn("outbox delivery failed", { id: row.id, topic: row.topic, attempts: row.attempts, error: outcome.error });
  }
  return tally;
}
