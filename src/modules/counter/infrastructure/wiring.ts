import "server-only";
import type { Actor } from "@/modules/identity";
import { analytics } from "@/shared/infrastructure/analytics";
import { rateLimiter, securityEvents } from "@/modules/security";
import type { CounterActor, CounterDeps } from "../application/ports";
import { counterDigests } from "./digests";
import { counterStore } from "./privileged-counter-store";
import { readCounterPhoto } from "./privileged-counter-photo";
import { readPhotoLink, signPhotoLink } from "./photo-link";
import { shiftCookie } from "./shift-cookie";

export function counterDeps(): CounterDeps {
  return {
    store: counterStore,
    shifts: shiftCookie,
    pinDigest: counterDigests.pin,
    inputDigest: counterDigests.input,
    cpfDigest: counterDigests.cpf,
    photoLink: (photoId, partnerId, staffId) => signPhotoLink(photoId, partnerId, staffId, Date.now()),
    parsePhotoLink: readPhotoLink,
    readPhoto: readCounterPhoto,
    now: () => Date.now(),
    limiter: rateLimiter,
    events: securityEvents,
    analytics: analytics(),
  };
}

/** The store's own device. `partnerId` comes from the profile, never from input. */
export function counterActor(actor: Actor): CounterActor {
  const p = actor.profile;
  return { accountId: actor.accountId, requestIp: actor.requestIp, partnerId: p.kind === "role" && p.role === "partner_owner" ? p.partnerId : null };
}
