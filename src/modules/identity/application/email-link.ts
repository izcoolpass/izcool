import { z } from "zod";
import { RATE_LIMITS } from "@/modules/security";
import { fail, ok, type Result } from "@/shared/kernel/result";
import type { IdentityDeps, RequestInfo } from "./deps";
import type { EmailLinkType, VerifiedLink } from "./ports";

/** Where each allowlisted link type lands. No `next` parameter at all: nothing to open-redirect. */
export const LINK_DESTINATION: Record<EmailLinkType, string> = {
  invite: "/convite",
  recovery: "/redefinir-senha",
  magiclink: "/ativar/concluir",
  // The old password page forwards to `<home>/conta` of the active area and keeps the flag.
  email_change: "/conta/senha?email=alterado",
};

const EMAIL_CHANGE_REFUSED = "/conta/senha?email=recusado";
const EMAIL_CHANGE_PENDING = "/conta/senha?email=pendente";

const linkInput = z.object({
  tokenHash: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/),
  type: z.enum(["invite", "recovery", "magiclink", "email_change"]),
});

/**
 * Exchanges an emailed `token_hash` for a session — only after the person pressed "Continuar" on
 * our interstitial (V30: a link opened by someone else, or pre-fetched by a mail scanner, does not
 * log anyone in by itself). Every attempt counts against the per-IP limit, because each one spends
 * the project's shared Auth quota.
 */
export async function confirmEmailLink(deps: IdentityDeps, raw: { tokenHash: string; type: string }, request: RequestInfo): Promise<Result<{ redirectTo: string }>> {
  if (request.ip) {
    const verdict = await deps.limiter.hit([{ rule: RATE_LIMITS.confirmIp, key: request.ip }]);
    if (!verdict.allowed) {
      await deps.events.record({ kind: "rate_limit.confirm", severity: "warning", statusCode: 429, ip: request.ip, path: "/auth/confirm" });
      return fail("RATE_LIMITED", { retryAfterSeconds: verdict.retryAfterSeconds });
    }
  }
  const parsed = linkInput.safeParse(raw);
  if (!parsed.success) {
    await deps.events.record({ kind: "auth.link_invalid", ip: request.ip, path: "/auth/confirm", metadata: { motivo: "parametros" } });
    return fail("PRECONDITION_FAILED");
  }
  const link = await deps.session.verifyEmailLink(parsed.data.tokenHash, parsed.data.type);
  if (!link) {
    await deps.events.record({ kind: "auth.link_invalid", ip: request.ip, path: "/auth/confirm", metadata: { motivo: "expirado", tipo: parsed.data.type } });
    return fail("PRECONDITION_FAILED");
  }
  if (parsed.data.type === "email_change") return applyConfirmedEmailChange(deps, link, request);
  return ok({ redirectTo: LINK_DESTINATION[parsed.data.type] });
}

/**
 * D115 — Auth switched auth.users.email the moment the link was verified; the app rows follow here.
 * The user comes from the verify response itself. If Auth still has the old e-mail (a first of two
 * confirmations), nothing is applied. Whenever the app cannot follow (the database refuses, or any
 * error), Auth is put back to the e-mail the app still has, so login and app never disagree; a
 * failed revert is a critical event.
 */
async function applyConfirmedEmailChange(deps: IdentityDeps, link: VerifiedLink, request: RequestInfo): Promise<Result<{ redirectTo: string }>> {
  const user = link.user;
  if (!user) {
    await recordOutcome(deps, request, null, false, "sem_usuario", link.sessionIssued);
    return ok({ redirectTo: EMAIL_CHANGE_REFUSED });
  }
  let appEmail: string | null = null;
  let refusal = "erro";
  try {
    const state = await deps.store.emailChangeState(user.id);
    appEmail = state?.email ?? null;
    if (state && state.email.toLowerCase() === user.email.toLowerCase()) return ok({ redirectTo: EMAIL_CHANGE_PENDING });
    if (state) {
      const applied = await deps.store.applyEmailChange(user.id, user.email);
      if (applied.status === "ok") {
        await deps.events.record({ kind: "auth.email_changed", actorAccountId: user.id, ip: request.ip, path: "/auth/confirm" });
        return ok({ redirectTo: LINK_DESTINATION.email_change });
      }
      appEmail = applied.appEmail;
      refusal = applied.status;
    }
  } catch {
    // Falls through to the revert below; the event carries only the motive.
  }
  const reverted = appEmail ? await deps.directory.setEmail(user.id, appEmail).catch(() => false) : false;
  await recordOutcome(deps, request, user.id, reverted, refusal, link.sessionIssued);
  return ok({ redirectTo: EMAIL_CHANGE_REFUSED });
}

async function recordOutcome(deps: IdentityDeps, request: RequestInfo, accountId: string | null, reverted: boolean, motivo: string, sessionIssued: boolean) {
  await deps.events.record({
    kind: reverted ? "auth.email_change_refused" : "auth.email_change_out_of_sync",
    severity: reverted ? "warning" : "critical",
    actorAccountId: accountId ?? undefined,
    ip: request.ip,
    path: "/auth/confirm",
    metadata: { motivo, sessao: sessionIssued },
  });
}
