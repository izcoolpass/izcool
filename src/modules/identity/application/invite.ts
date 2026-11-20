import { z } from "zod";
import { RATE_LIMITS } from "@/modules/security";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { newPasswordSchema } from "../domain/credentials";
import { recentLinkLogin } from "../domain/link-login";
import type { IdentityDeps, RequestInfo } from "./deps";
import { throttledMessage } from "./login";
import { LINK_EXPIRED_MESSAGE } from "./passwords";
import { liveLinkSession } from "./session-gate";

const INVITE_USED = "Este convite já foi usado. Entre com seu e-mail e senha.";

const acceptInput = z.object({
  password: z.string(),
  passwordConfirm: z.string(),
  acceptTerms: z.boolean().refine((v) => v, "Aceite os termos para continuar."),
});

/**
 * US2.2 — first access from the invite link. Allowed only while the account is still `invited`,
 * the session is live (AUTH-7) AND it was born from the link less than 30 min ago (V03). Consents are stored with
 * document hash, IP and user agent; other sessions are signed out.
 */
export async function acceptInvite(deps: IdentityDeps, raw: z.input<typeof acceptInput>, request: RequestInfo): Promise<Result<{ redirectTo: string }>> {
  const gate = await liveLinkSession(deps, "invited", INVITE_USED);
  if (!gate.success) return gate;
  const { claims, context } = gate.data;
  if (!recentLinkLogin(claims.amr, deps.now() / 1000)) return fail("PRECONDITION_FAILED", { message: LINK_EXPIRED_MESSAGE });

  const parsed = acceptInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const password = newPasswordSchema.safeParse(parsed.data);
  if (!password.success) return failFromZod(password.error);

  const verdict = await deps.limiter.hit([{ rule: RATE_LIMITS.inviteAcceptAccount, key: claims.accountId }]);
  if (!verdict.allowed) return fail("RATE_LIMITED", { message: throttledMessage(verdict.retryAfterSeconds), retryAfterSeconds: verdict.retryAfterSeconds });

  if ((await deps.session.updatePassword(password.data.password)) === "rejected") {
    return fail("VALIDATION_FAILED", { fields: { password: ["Escolha uma senha diferente e mais forte."] } });
  }
  const accepted = await deps.store.acceptInvite({ accountId: claims.accountId, email: context.account.email, ip: request.ip, userAgent: request.userAgent });
  if (accepted === "not_invited") return fail("PRECONDITION_FAILED", { message: INVITE_USED });

  await deps.session.signOut("others");
  if (accepted === "ok_bound") deps.analytics?.track("member_activated", { method: "invite" });
  await deps.events.record({ kind: "auth.invite_accepted", actorAccountId: claims.accountId, ip: request.ip, path: "/convite" });
  return ok({ redirectTo: "/escolher-perfil" });
}
