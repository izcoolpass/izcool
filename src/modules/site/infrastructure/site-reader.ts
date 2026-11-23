import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { log } from "@/shared/infrastructure/logger";
import { DEFAULT_SITE, resolveSite, type ResolvedSite } from "../domain/content";
import { privilegedSiteStore } from "./privileged-site-store";

export const SITE_SETTINGS_TAG = "site-settings";

const cached = unstable_cache(() => privilegedSiteStore.read(), ["site-settings"], { revalidate: 60, tags: [SITE_SETTINGS_TAG] });

/**
 * What the marketing pages render: defaults with the saved overrides on top. Cached for a minute and dropped on save
 * (`updateTag`), then once per request. A failed read never breaks a page: it logs and the pages show the defaults.
 */
export const getSiteContent = cache(async (): Promise<ResolvedSite> => {
  try {
    const row = await cached();
    return resolveSite(row.content, row.images);
  } catch (error) {
    log.warn("site settings read failed", { reason: error instanceof Error ? error.message : "unknown" });
    return DEFAULT_SITE;
  }
});
