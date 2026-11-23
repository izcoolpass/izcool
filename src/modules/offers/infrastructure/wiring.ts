import "server-only";
import { openCardOf, type Actor } from "@/modules/identity";
import { analytics } from "@/shared/infrastructure/analytics";
import { rateLimiter, securityEvents } from "@/modules/security";
import type { ModeratorActor, OfferOwnerActor, OffersDeps } from "../application/ports";
import { benefitStore } from "./benefit-store";

export function offersDeps(): OffersDeps {
  return { benefits: benefitStore, limiter: rateLimiter, events: securityEvents, analytics: analytics() };
}

/** The owner of the active store. `partnerId` comes from the profile, never from input. */
export function offerOwner(actor: Actor): OfferOwnerActor {
  const p = actor.profile;
  return { accountId: actor.accountId, requestIp: actor.requestIp, partnerId: p.kind === "role" && p.role === "partner_owner" ? p.partnerId : null };
}

/** Staff of the active school: both see the offers, only the coordination (school_admin) moderates them. */
export function offerModerator(actor: Actor): ModeratorActor {
  const p = actor.profile;
  const staff = p.kind === "role" && (p.role === "school_admin" || p.role === "school_staff");
  return { accountId: actor.accountId, requestIp: actor.requestIp, schoolId: staff ? p.schoolId : null, isCoordinator: staff && p.role === "school_admin" };
}

/** The card the member is using: its school and whether it is an employee card (the audience of the offers it may see). */
export function memberCard(actor: Actor): { schoolId: string; employee: boolean } | null {
  const card = openCardOf(actor.profile);
  return card ? { schoolId: card.schoolId, employee: card.memberKind === "employee" } : null;
}
