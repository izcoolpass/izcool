import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { canonicalEmail } from "@/shared/domain/email";
import { isDemoMode, serverEnv } from "@/shared/infrastructure/env";
import { authAdmin } from "@/shared/infrastructure/supabase/privileged-admin";
import { runOutbox, type OutboxHandler, type OutboxOptions, type OutboxOutcome, type OutboxRow } from "@/shared/infrastructure/privileged-outbox-worker";
import { deliverNoticeRow } from "@/modules/security";

const invitePayload = z.object({ account_id: z.uuid(), email: z.email(), full_name: z.string().max(120).optional() });

type Outcome = OutboxOutcome;

/**
 * `auth.invite`: Supabase emails the invite (template → /auth/confirm). A user who already exists
 * in Auth (re-invite, or a confirmed account given a new role) gets a recovery link instead, which
 * lands on /convite through the same link-login rules (V03). The mail always goes to the account's
 * CURRENT address, never to the payload's: a corrected or Gmail-variant address must not create a
 * second Auth user.
 */
async function deliverInvite(raw: unknown, row: OutboxRow): Promise<Outcome> {
  const account = { status: row.accountStatus, email: row.accountEmail };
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

/** D121: the demo sends nothing; the row is settled as sent so no operator screen shows a failure. */
const demoHandled: OutboxHandler = async () => ({ kind: "sent" });

const HANDLERS: Record<string, OutboxHandler> = {
  "auth.invite": deliverInvite,
  "email.notice": deliverNoticeRow,
};

const DEMO_HANDLERS: Record<string, OutboxHandler> = { "auth.invite": demoHandled, "email.notice": demoHandled };

/** Delivers due outbox rows (invites and notices). See `runOutbox` for leasing, backoff and the dead state. */
export function deliverOutbox(limit = 10, options: Omit<OutboxOptions, "limit"> = {}): Promise<{ sent: number; retried: number; failed: number }> {
  return runOutbox(isDemoMode() ? DEMO_HANDLERS : HANDLERS, { ...options, limit });
}
