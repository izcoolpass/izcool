import type { MfaActor, MfaDeps } from "./ports";

export interface MfaStatus {
  enabled: boolean;
  enabledSince: Date | null;
  unusedCodes: number;
  codesGeneratedAt: Date | null;
}

/** Whether the account has an active TOTP factor: the cheap check behind the second-step redirects (no database count). */
export async function hasVerifiedFactor(deps: Pick<MfaDeps, "session">): Promise<boolean> {
  return ((await deps.session.factors())?.verified.length ?? 0) > 0;
}

/** What the account page shows. `enabled` is false when Auth cannot be reached (nothing is claimed). */
export async function readMfaStatus(deps: Pick<MfaDeps, "session" | "store">, actor: MfaActor): Promise<MfaStatus> {
  const [factors, codes] = await Promise.all([deps.session.factors(), deps.store.codeSummary(actor.accountId)]);
  const factor = factors?.verified[0];
  return {
    enabled: Boolean(factor),
    enabledSince: factor ? new Date(factor.createdAt) : null,
    unusedCodes: codes.unused,
    codesGeneratedAt: codes.generatedAt ? new Date(codes.generatedAt) : null,
  };
}
