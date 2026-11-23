import "server-only";
import type { BillingActor, BillingDeps } from "../application/ports";
import { privilegedBillingStore } from "./privileged-billing-store";

export function billingDeps(): BillingDeps {
  return { store: privilegedBillingStore };
}

/** The session's actor, structurally typed so this module never imports identity. */
export function billingActor(actor: { accountId: string; requestIp: string | null; profile: { kind: string; role?: string } }): BillingActor {
  return { accountId: actor.accountId, requestIp: actor.requestIp, isSuperAdmin: actor.profile.kind === "role" && actor.profile.role === "super_admin" };
}
