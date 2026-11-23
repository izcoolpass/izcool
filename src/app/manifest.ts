import type { MetadataRoute } from "next";
import { brandIconUrl } from "@/modules/brand";
import { brand } from "@/shared/config/brand";
import { currentBrandSlot } from "./_shell/brand-icons";

// Per request: the icons depend on the host, and at build time (Vercel) the server env does not exist yet.
export const dynamic = "force-dynamic";

/** PWA install (D29, D92). The icons are the ones of the address the manifest was asked on (D131). `/login` sends a signed-in user straight to their own area. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { slot, version } = await currentBrandSlot();
  return {
    name: brand.name,
    short_name: brand.shortName,
    description: brand.description,
    id: "/",
    lang: "pt-BR",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    prefer_related_applications: false,
    categories: ["education", "lifestyle"],
    orientation: "portrait",
    background_color: brand.backgroundColor,
    theme_color: brand.themeColor,
    icons: [
      { src: brandIconUrl(slot, "192", version), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: brandIconUrl(slot, "512", version), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: brandIconUrl(slot, "maskable", version), sizes: "512x512", type: "image/png", purpose: "maskable" },
      // The monochrome mask belongs to the shipped logo: an uploaded icon has none.
      ...(version ? [] : [{ src: "/icons/monochrome-512.png", sizes: "512x512", type: "image/png", purpose: "monochrome" as const }]),
    ],
  };
}
