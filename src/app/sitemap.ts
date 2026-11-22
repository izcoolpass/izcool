import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { SITE_PAGES, absoluteUrl, siteOrigin } from "@/modules/site";
import { serverEnv } from "@/shared/infrastructure/env";
import { requestHostKind } from "@/shared/infrastructure/http/request-host";

/** D124: the marketing pages, only on the marketing address. Every other address has nothing to index. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (requestHostKind(await headers(), serverEnv()) !== "marketing") return [];
  const { origin, base } = siteOrigin();
  return SITE_PAGES.map((page) => ({ url: absoluteUrl(origin, page, base), changeFrequency: "monthly", priority: page === "/" ? 1 : 0.7 }));
}
