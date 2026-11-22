import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { siteOrigin } from "@/modules/site";
import { serverEnv } from "@/shared/infrastructure/env";
import { requestHostKind } from "@/shared/infrastructure/http/request-host";

/**
 * D124: the marketing address is meant to be found (all pages, with a sitemap). Every other address keeps the
 * rule from SPECKS V21: only the landing page may be indexed.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  if (requestHostKind(await headers(), serverEnv()) === "marketing") {
    return { rules: [{ userAgent: "*", allow: "/" }], sitemap: `${siteOrigin().origin}/sitemap.xml` };
  }
  return { rules: [{ userAgent: "*", allow: "/$", disallow: "/" }] };
}
