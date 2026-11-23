import "server-only";
import { after } from "next/server";
import { deliverOutbox, type Actor } from "@/modules/identity";
import { rateLimiter, securityEvents } from "@/modules/security";
import { isDemoMode } from "@/shared/infrastructure/env";
import { log } from "@/shared/infrastructure/logger";
import type { GuardianActor, GuardianshipDeps } from "../application/ports";
import { privilegedGuardianAuthUsers, privilegedGuardianStore } from "./privileged-guardian-store";

export function guardianshipDeps(): GuardianshipDeps {
  return {
    store: privilegedGuardianStore,
    authUsers: privilegedGuardianAuthUsers,
    limiter: rateLimiter,
    events: securityEvents,
    // After the response is sent: staff never wait on the e-mail provider.
    outbox: { deliverSoon: () => after(() => deliverOutbox(5, { newestFirst: true }).catch((e: unknown) => log.error("outbox kick failed", {}, e))) },
    demo: isDemoMode(),
  };
}

/** Coordination and secretaria of the active school; any other profile yields no school and every use case refuses it. */
export function guardianActor(actor: Actor): GuardianActor {
  const p = actor.profile;
  const schoolId = p.kind === "role" && (p.role === "school_admin" || p.role === "school_staff") ? p.schoolId : null;
  return { accountId: actor.accountId, requestIp: actor.requestIp, schoolId };
}
