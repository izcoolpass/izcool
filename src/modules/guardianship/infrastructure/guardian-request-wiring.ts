import "server-only";
import { after } from "next/server";
import { deliverOutbox, type Actor } from "@/modules/identity";
import { rateLimiter, securityEvents } from "@/modules/security";
import { log } from "@/shared/infrastructure/logger";
import type { ClaimActor, GuardianRequestDeps } from "../application/guardian-request-ports";
import { privilegedGuardianRequestStore } from "./privileged-guardian-request-store";

export function guardianRequestDeps(): GuardianRequestDeps {
  return {
    store: privilegedGuardianRequestStore,
    limiter: rateLimiter,
    events: securityEvents,
    // After the response is sent: staff never wait on the e-mail provider.
    outbox: { deliverSoon: () => after(() => deliverOutbox(5, { newestFirst: true }).catch((e: unknown) => log.error("outbox kick failed", {}, e))) },
  };
}

/** Any signed-in account, whatever its active profile: the person asks for themself. */
export function claimActor(actor: Actor): ClaimActor {
  return { accountId: actor.accountId, requestIp: actor.requestIp };
}
