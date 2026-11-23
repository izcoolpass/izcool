import type { Metadata } from "next";
import { serverEnv } from "@/shared/infrastructure/env";
import { imageUrl } from "../domain/content";
import { absoluteUrl, type SitePage } from "../domain/links";
import { OG_IMAGE, PAGE_META } from "../domain/seo";
import { getSiteContent } from "../infrastructure/site-reader";

/** Where the site lives: the marketing address when there is one, otherwise this deployment (under /site). */
export function siteOrigin(): { origin: string; base: "" | "/site" } {
  const env = serverEnv();
  return env.MARKETING_SITE_URL ? { origin: new URL(env.MARKETING_SITE_URL).origin, base: "" } : { origin: new URL(env.NEXT_PUBLIC_SITE_URL).origin, base: "/site" };
}

/** Metadata of a site page: title, description, canonical, Open Graph and Twitter card; the share image is the one the admin uploaded (D130) or the kit's. */
export async function pageMetadata(page: SitePage): Promise<Metadata> {
  const { origin, base } = siteOrigin();
  const { title, description } = PAGE_META[page];
  const url = absoluteUrl(origin, page, base);
  const { images } = await getSiteContent();
  const share = images.og ? { ...OG_IMAGE, url: imageUrl(images.og.file) } : OG_IMAGE;
  return {
    metadataBase: new URL(origin),
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", locale: "pt_BR", siteName: "Izcool pass", title, description, url, images: [share] },
    twitter: { card: "summary_large_image", title, description, images: [share.url] },
  };
}
