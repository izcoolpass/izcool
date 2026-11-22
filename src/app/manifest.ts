import type { MetadataRoute } from "next";
import { brand } from "@/shared/config/brand";

/** PWA install (D29, D92). `/login` sends a signed-in user straight to their own area. */
export default function manifest(): MetadataRoute.Manifest {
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
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/monochrome-512.png", sizes: "512x512", type: "image/png", purpose: "monochrome" },
    ],
  };
}
