import type { MetadataRoute } from "next";

// Only the landing page may be indexed (SPECKS V21).
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/$", disallow: "/" }] };
}
