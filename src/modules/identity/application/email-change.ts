import { z } from "zod";
import { RATE_LIMITS } from "@/modules/security";
import { DEMO_NO_EMAIL } from "@/shared/domain/demo";
import { canonicalEmail } from "@/shared/domain/email";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { formatEmailChangeDate, nextEmailChangeAt } from "../domain/email-change";
import type { IdentityDeps } from "./deps";
import { throttledMessage } from "./login";

export const EMAIL_TAKEN_MESSAGE = "Este e-mail já pertence a outra conta. Use outro endereço.";
export const EMAIL_INVALID_MESSAGE = "Informe um e-mail válido.";
export const EMAIL_SAME_MESSAGE = "Este já é o seu e-mail.";

const changeInput = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Informe um e-mail válido.")
    .pipe(z.email("Informe um e-mail válido.")),
  currentPassword: z.string().min(1, "Informe sua senha atual.").max(72, "Informe sua senha atual."),
});

export interface EmailChangeActor {
  accountId: string;
  email: string;
  requestIp: string | null;
}

/**
 * D115 — the person changes their own login e-mail. Needs the current password; one change per 30
 * days; unique by canonical e-mail. Auth mails a confirmation link to the NEW address; nothing
 * changes until it is opened (the confirm step applies it to the app rows).
 */
export async function requestEmailChange(deps: IdentityDeps, actor: EmailChangeActor, raw: { email: string; currentPassword: string }): Promise<Result<{ sentTo: string }>> {
  if (deps.demo) return fail("UNAVAILABLE", { message: DEMO_NO_EMAIL }); // D121
  const parsed = changeInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const { email, currentPassword } = parsed.data;

  const verdict = await deps.limiter.hit([
    { rule: RATE_LIMITS.emailChangeAccount, key: actor.accountId },
    { rule: RATE_LIMITS.emailChangeAccountDaily, key: actor.accountId },
  ]);
  if (!verdict.allowed) {
    await deps.events.record({ kind: "rate_limit.email_change", severity: "warning", statusCode: 429, actorAccountId: actor.accountId, ip: actor.requestIp, path: "/conta" });
    return fail("RATE_LIMITED", { message: throttledMessage(verdict.retryAfterSeconds), retryAfterSeconds: verdict.retryAfterSeconds });
  }

  const state = await deps.store.emailChangeState(actor.accountId);
  if (!state) return fail("NOT_FOUND");
  const next = nextEmailChangeAt(state.emailChangedAt, new Date(deps.now()));
  if (next) return fail("PRECONDITION_FAILED", { message: `Você poderá trocar o e-mail de novo em ${formatEmailChangeDate(next)}.` });
  if (canonicalEmail(email) === canonicalEmail(state.email)) return fail("VALIDATION_FAILED", { fields: { email: [EMAIL_SAME_MESSAGE] } });
  // No "is this address taken?" lookup before the password check: it would let a signed-in session
  // probe which e-mails have accounts. Auth refuses an exact duplicate after reauth (`exists`), and
  // apply_email_change refuses a canonical one (Gmail variant) at confirm time and Auth is reverted.

  const outcome = await deps.mailer.requestEmailChange(state.email, currentPassword, email);
  if (outcome === "wrong_current") {
    await deps.events.record({ kind: "auth.email_change_failed", severity: "warning", actorAccountId: actor.accountId, ip: actor.requestIp, path: "/conta" });
    return fail("VALIDATION_FAILED", { fields: { currentPassword: ["Senha atual incorreta."] } });
  }
  if (outcome === "invalid") return fail("VALIDATION_FAILED", { fields: { email: [EMAIL_INVALID_MESSAGE] } });
  if (outcome === "exists") return fail("CONFLICT", { fields: { email: [EMAIL_TAKEN_MESSAGE] } });
  if (outcome === "rate_limited") return fail("RATE_LIMITED", { message: "Enviamos e-mails demais agora. Tente de novo em alguns minutos." });
  if (outcome === "failed") return fail("UNAVAILABLE");
  return ok({ sentTo: email });
}
