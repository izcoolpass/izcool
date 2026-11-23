import "server-only";
import { unstable_cache } from "next/cache";
import { log } from "@/shared/infrastructure/logger";
import type { BrandIconRow } from "../application/ports";
import { privilegedBrandStore } from "./privileged-brand-store";

export const BRAND_ICONS_TAG = "brand-icons";

const cached = unstable_cache(() => privilegedBrandStore.list(), ["brand-icons"], { revalidate: 300, tags: [BRAND_ICONS_TAG] });

/**
 * The uploaded icons, read on every page render (the root layout asks), so cached for 5 minutes and dropped on save
 * (`updateTag`). A failed read never breaks a page: no uploads means the shipped icons.
 */
export async function currentBrandIcons(): Promise<BrandIconRow[]> {
  try {
    return await cached();
  } catch (error) {
    log.warn("brand icons read failed", { reason: error instanceof Error ? error.message : "unknown" });
    return [];
  }
}
