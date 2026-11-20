import { z } from "zod";
import { RATE_LIMITS } from "@/modules/security";
import { fail, ok, type Result } from "@/shared/kernel/result";
import type { IdentityDeps, RequestInfo } from "./deps";
import type { EmailLinkType } from "./ports";

/** Where each allowlisted link type lands. No `next` parameter at all: nothing to open-redirect. */
export const LINK_DESTINATION: Record<EmailLinkType, string> = {
  invite: "/convite",
  recovery: "/redefinir-senha",
  magiclink: "/ativar/concluir",
};

const linkInput = z.object({
  tokenHash: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/),
  type: z.enum(["invite", "recovery", "magiclink"]),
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
  if (!(await deps.session.verifyEmailLink(parsed.data.tokenHash, parsed.data.type))) {
    await deps.events.record({ kind: "auth.link_invalid", ip: request.ip, path: "/auth/confirm", metadata: { motivo: "expirado", tipo: parsed.data.type } });
    return fail("PRECONDITION_FAILED");
  }
  return ok({ redirectTo: LINK_DESTINATION[parsed.data.type] });
}
