import "server-only";
import { serverEnv } from "@/shared/infrastructure/env";
import { adminSiteUrl, buildNotice, noticePayload, outcomeFromStatus, type NoticeOutcome } from "./notice-email";

const RESEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;

/**
 * `email.notice`: sends one transactional mail through the Resend HTTP API (no SDK). The key and the
 * sender come from `serverEnv()`; without a key the row fails with a reason the operator can read.
 * `Idempotency-Key` ties a retry of the same outbox row to one mail (a lost response never double-sends).
 */
export async function deliverNotice(raw: unknown, outboxId: number): Promise<NoticeOutcome> {
  const payload = noticePayload.safeParse(raw);
  if (!payload.success) return { kind: "failed", error: "payload inválido" };
  const env = serverEnv();
  // D121: the demo sends no mail. Report "sent" like deliverNoticeRow does, so the outbox row settles instead of piling up as a failure.
  if (env.DEMO_MODE === "on") return { kind: "sent" };
  if (!env.RESEND_API_KEY) return { kind: "failed", error: "Envio de avisos não configurado (RESEND_API_KEY).", code: "not_configured" };
  const mail = buildNotice(payload.data, adminSiteUrl(env));
  if (!mail) return { kind: "failed", error: "payload inválido" };

  let response: Response;
  try {
    response = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `outbox-${outboxId}` },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: payload.data.to, subject: mail.subject, html: mail.html, text: mail.text, ...(payload.data.replyTo ? { reply_to: payload.data.replyTo } : {}) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { kind: "retry", error: "Não foi possível falar com o serviço de e-mail. Uma nova tentativa acontece automaticamente." };
  }
  return outcomeFromStatus(response.status);
}
