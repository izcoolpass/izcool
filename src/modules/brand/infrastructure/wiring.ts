import "server-only";
import { randomUUID } from "node:crypto";
import { brand } from "@/shared/config/brand";
import { toIconSet } from "@/shared/infrastructure/image/site";
import { ICON_MIN_SIDE } from "../domain/slots";
import type { BrandActor, BrandDeps } from "../application/ports";
import { brandFiles } from "./privileged-brand-files";
import { privilegedBrandStore } from "./privileged-brand-store";

/** Production composition of the icon use cases. The maskable background is the brand's cobalt (`brand.themeColor`). */
export function brandDeps(): BrandDeps {
  return {
    store: privilegedBrandStore,
    files: brandFiles,
    images: { icons: (bytes) => toIconSet(bytes, { minSide: ICON_MIN_SIDE, background: brand.themeColor }) },
    newId: () => randomUUID(),
  };
}

/** The session's actor, structurally typed so this module never imports identity. */
export function brandActor(actor: { accountId: string; requestIp: string | null; profile: { kind: string; role?: string } }): BrandActor {
  return { accountId: actor.accountId, requestIp: actor.requestIp, isSuperAdmin: actor.profile.kind === "role" && actor.profile.role === "super_admin" };
}
