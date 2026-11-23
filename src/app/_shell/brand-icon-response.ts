import { brandDeps, brandIconFile, currentBrandIcons, DEFAULT_ICON_PATH, isBrandSize, type BrandSize } from "@/modules/brand";

const LIVE_CACHE = "public, max-age=3600, stale-while-revalidate=86400";
const VERSIONED_CACHE = "public, max-age=31536000, immutable";

/**
 * D131 — the icon of `slot` and `size` for a request: the uploaded PNG, or a redirect to the file that ships with
 * the app. The URL the page links carries the upload id (`?v=`), which makes it immutable; without it (browsers
 * asking for `/favicon.ico`, old manifests) the answer is cached for an hour.
 */
export async function brandIconResponse(input: { slot: string; size: string; v?: string | null }): Promise<Response> {
  const result = await brandIconFile(brandDeps(), await currentBrandIcons(), input);
  if (!result.success) return Response.json(result, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  if (result.data.kind === "default") {
    const size: BrandSize = isBrandSize(input.size) ? input.size : "32";
    // Relative on purpose: behind the Vercel proxy `request.url` may carry the wrong scheme, and the CSP's
    // upgrade-insecure-requests would turn an absolute http:// target into a failing https:// one.
    return new Response(null, { status: 307, headers: { Location: DEFAULT_ICON_PATH[size], "Cache-Control": "public, max-age=300" } });
  }
  return new Response(new Uint8Array(result.data.bytes), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": result.data.current ? VERSIONED_CACHE : LIVE_CACHE,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
