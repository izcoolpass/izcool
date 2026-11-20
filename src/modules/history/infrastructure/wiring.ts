import "server-only";
import type { Actor } from "@/modules/identity";
import { rateLimiter, securityEvents } from "@/modules/security";
import { serverEnv } from "@/shared/infrastructure/env";
import type { HistoryDeps, MemberViewer, StoreViewer } from "../application/ports";
import { historyStore } from "./history-queries";

export function historyDeps(): HistoryDeps {
  return { store: historyStore, limiter: rateLimiter, events: securityEvents, now: () => new Date(), defaultTimeZone: serverEnv().DEFAULT_TIME_ZONE };
}

/** The member whose card is open. `card` is null on any other profile; the ids come from the session. */
export function memberViewer(actor: Actor): MemberViewer {
  const p = actor.profile;
  return { accountId: actor.accountId, card: p.kind === "card" ? { memberId: p.id, schoolId: p.schoolId } : null };
}

/** The owner of the active store. `partnerId` comes from the profile, never from input. */
export function storeViewer(actor: Actor): StoreViewer {
  const p = actor.profile;
  return { accountId: actor.accountId, requestIp: actor.requestIp ?? null, partnerId: p.kind === "role" && p.role === "partner_owner" ? p.partnerId : null };
}
