import "server-only";
import { randomUUID } from "node:crypto";
import { toHeroWebp, toShareJpeg } from "@/shared/infrastructure/image/site";
import { HERO_MAX_WIDTH, HERO_MIN_WIDTH, SHARE_HEIGHT, SHARE_WIDTH } from "../domain/content";
import type { SiteActor, SiteDeps } from "../application/site-ports";
import { siteFiles } from "./privileged-site-files";
import { privilegedSiteStore } from "./privileged-site-store";

/** Production composition of the site editor use cases. */
export function siteDeps(): SiteDeps {
  return {
    store: privilegedSiteStore,
    files: siteFiles,
    images: {
      hero: (bytes) => toHeroWebp(bytes, { maxWidth: HERO_MAX_WIDTH, minWidth: HERO_MIN_WIDTH }),
      share: (bytes) => toShareJpeg(bytes, { width: SHARE_WIDTH, height: SHARE_HEIGHT }),
    },
    newId: () => randomUUID(),
  };
}

/** The session's actor, structurally typed so this module never imports identity. */
export function siteActor(actor: { accountId: string; requestIp: string | null; profile: { kind: string; role?: string } }): SiteActor {
  return { accountId: actor.accountId, requestIp: actor.requestIp, isSuperAdmin: actor.profile.kind === "role" && actor.profile.role === "super_admin" };
}
