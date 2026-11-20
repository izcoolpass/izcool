import { fail, ok, type Result } from "@/shared/kernel/result";
import type { IdentityDeps } from "./deps";
import type { AccountStatus, AuthClaims, SessionContext } from "./ports";

export const SUSPENDED_MESSAGE = "Esta conta está suspensa. Fale com a sua escola.";

/**
 * Link-born actions (invite, recovery, activation) need more than valid JWT claims (AUTH-7): the
 * session must still be live — not revoked by a password change or a suspension — and the account
 * in the status the step expects. Revoked → UNAUTHENTICATED (the action sends the user to /login,
 * as `requireSession` does); suspended → FORBIDDEN; wrong status → PRECONDITION_FAILED.
 */
export async function liveLinkSession(
  deps: Pick<IdentityDeps, "session" | "store">,
  expected: AccountStatus,
  wrongStatusMessage: string,
): Promise<Result<{ claims: AuthClaims; context: SessionContext }>> {
  const claims = await deps.session.claims();
  if (!claims) return fail("UNAUTHENTICATED");
  const context = await deps.store.sessionContext(claims);
  if (!context || !context.sessionLive) return fail("UNAUTHENTICATED");
  if (context.account.status === "suspended") return fail("FORBIDDEN", { message: SUSPENDED_MESSAGE });
  if (context.account.status !== expected) return fail("PRECONDITION_FAILED", { message: wrongStatusMessage });
  return ok({ claims, context });
}
