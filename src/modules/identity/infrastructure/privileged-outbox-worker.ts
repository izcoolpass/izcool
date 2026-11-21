import "server-only";
import { createClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { canonicalEmail } from "@/shared/domain/email";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { serverEnv } from "@/shared/infrastructure/env";
import { log } from "@/shared/infrastructure/logger";
import { authAdmin } from "@/shared/infrastructure/supabase/privileged-admin";

const MAX_ATTEMPTS = 5;
const LEASE = "5 minutes";

const invitePayload = z.object({ account_id: z.uuid(), email: z.email(), full_name: z.string().max(120).optional() });

type Outcome = { kind: "sent" } | { kind: "retry"; error: string } | { kind: "failed"; error: string };

/** The account behind a leased row, joined in the lease query (one query for the whole batch). */
interface AccountSnapshot {
  status: string | null;
  email: string | null;
}

/**
 * `auth.invite`: Supabase emails the invite (template → /auth/confirm). A user who already exists
 * in Auth (re-invite, or a confirmed account given a new role) gets a recovery link instead, which
 * lands on /convite through the same link-login rules (V03). The mail always goes to the account's
 * CURRENT address, never to the payload's: a corrected or Gmail-variant address must not create a
 * second Auth user.
 */
async function deliverInvite(raw: unknown, account: AccountSnapshot): Promise<Outcome> {
  const payload = invitePayload.safeParse(raw);
  if (!payload.success) return { kind: "failed", error: "payload inválido" };
  if (!account.status || !account.email) return { kind: "failed", error: "Conta não encontrada." };
  if (account.status === "active") return { kind: "sent" }; // already activated: no stale invite or recovery mail
  if (account.status === "suspended") return { kind: "failed", error: "Conta suspensa." };
  if (canonicalEmail(payload.data.email) !== canonicalEmail(account.email)) return { kind: "failed", error: "Substituído: o e-mail da conta mudou." };
  const email = account.email;
  const env = serverEnv();
  const { error } = await authAdmin().inviteUserByEmail(email, {
    redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/convite`,
    data: { full_name: payload.data.full_name },
  });
  if (!error) return { kind: "sent" };
  if (error.status === 422 || error.code === "email_exists" || error.code === "user_already_exists") {
    const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const recovery = await anon.auth.resetPasswordForEmail(email, { redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/convite` });
    if (!recovery.error) return { kind: "sent" };
    return { kind: "retry", error: explain(recovery.error.code, recovery.error.status) };
  }
  if (error.code === "email_address_invalid" || error.code === "email_address_not_authorized") {
    return { kind: "failed", error: "E-mail recusado pelo servidor de envio (configure o SMTP do Supabase ou confira o endereço)" };
  }
  return { kind: "retry", error: explain(error.code, error.status) };
}

/** Operator-facing reason (pt-BR) for a failed delivery attempt; the raw code stays in the log. */
function explain(code: string | undefined, status: number | undefined): string {
  if (status === 429 || code === "over_email_send_rate_limit") return "Limite de envio de e-mails atingido. Uma nova tentativa acontece automaticamente.";
  if (status && status >= 500) return "O serviço de e-mail está instável. Uma nova tentativa acontece automaticamente.";
  return `Falha no envio (${code ?? status ?? "desconhecida"}). Uma nova tentativa acontece automaticamente.`;
}

const HANDLERS: Record<string, (payload: unknown, account: AccountSnapshot) => Promise<Outcome>> = {
  "auth.invite": deliverInvite,
};

/**
 * Delivers due outbox rows. Rows are LEASED first (next attempt pushed 5 min ahead, attempts + 1)
 * in a short transaction, together with the invite's account status and e-mail (no per-row query), so a crash mid-delivery never loses a row and two workers never send
 * the same one. Backoff: 2^attempts minutes; after 5 attempts the row is `dead`.
 */
export async function deliverOutbox(limit = 10): Promise<{ sent: number; retried: number; failed: number }> {
  const leased = await withSystemTransaction({ actorAccountId: null, purpose: "outbox: lease" }, (tx) =>
    tx.execute<{ id: number; topic: string; payload: unknown; attempts: number; account_status: string | null; account_email: string | null }>(sql`
      with leased as (
        update app.outbox o set next_attempt_at = now() + ${LEASE}::interval, attempts = o.attempts + 1
         where o.id in (select id from app.outbox where status = 'pending' and next_attempt_at <= now()
                         order by id limit ${limit} for update skip locked)
        returning o.id, o.topic, o.payload, o.attempts)
      select l.id, l.topic, l.payload, l.attempts, a.status::text as account_status, a.email::text as account_email
        from leased l
        left join app.accounts a on l.topic = 'auth.invite'
         and a.id = case when l.payload->>'account_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (l.payload->>'account_id')::uuid end
       order by l.id`),
  );
  const tally = { sent: 0, retried: 0, failed: 0 };
  for (const row of leased) {
    const handler = HANDLERS[row.topic];
    const outcome: Outcome = handler ? await handler(row.payload, { status: row.account_status, email: row.account_email }).catch((e: unknown) => ({ kind: "retry" as const, error: String(e).slice(0, 200) })) : { kind: "failed", error: "tópico sem entregador" };
    const dead = outcome.kind === "retry" && row.attempts >= MAX_ATTEMPTS;
    await withSystemTransaction({ actorAccountId: null, purpose: "outbox: settle" }, (tx) =>
      outcome.kind === "sent"
        ? tx.execute(sql`update app.outbox set status = 'sent', processed_at = now(), last_error = null where id = ${row.id} and status = 'pending'`)
        : tx.execute(sql`update app.outbox set
              status = ${outcome.kind === "failed" ? "failed" : dead ? "dead" : "pending"}::app.outbox_status,
              last_error = ${(dead ? "Não foi possível entregar depois de 5 tentativas. Confira o e-mail e use Reenviar convite." : outcome.error).slice(0, 500)},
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
