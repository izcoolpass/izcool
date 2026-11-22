import type { Result } from "@/shared/kernel/result";
import { checkTotp } from "./attempts";
import type { MfaActor, MfaDeps, MfaRequest } from "./ports";

/** Login step 2: the code from the app lifts the session to aal2 (the caller then redirects). */
export async function verifyChallenge(deps: MfaDeps, actor: MfaActor, raw: { code: string }, request: MfaRequest): Promise<Result<true>> {
  return checkTotp(deps, actor, request, raw.code ?? "");
}
