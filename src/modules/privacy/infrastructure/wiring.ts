import "server-only";
import type { PrivacyActor, PrivacyDeps } from "../application/ports";
import { privilegedPrivacyStore } from "./privileged-privacy-store";

export function privacyDeps(): PrivacyDeps {
  return { store: privilegedPrivacyStore, now: () => new Date() };
}

/** The session's actor, structurally typed so this module never imports identity (identity imports privacy). */
export function privacyActor(actor: { accountId: string; requestIp: string | null; profile: { kind: string; role?: string } }): PrivacyActor {
  return { accountId: actor.accountId, requestIp: actor.requestIp, isSuperAdmin: actor.profile.kind === "role" && actor.profile.role === "super_admin" };
}
