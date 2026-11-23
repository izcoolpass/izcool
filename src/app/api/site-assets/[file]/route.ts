import { siteAssetFile, siteDeps } from "@/modules/site";

/** One year: the file name changes with every upload, so a kept copy is never stale (D130). */
const ASSET_CACHE = "public, max-age=31536000, immutable";

/**
 * D130 — an image of the marketing site (hero pictures, share image), from the private bucket. Public marketing
 * content: no sign-in, long cache. Only file names the server writes are served; errors use the Result envelope.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/site-assets/[file]">) {
  const result = await siteAssetFile(siteDeps(), await params);
  if (!result.success) return Response.json(result, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  return new Response(new Uint8Array(result.data.bytes), {
    headers: {
      "Content-Type": result.data.contentType,
      "Cache-Control": ASSET_CACHE,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
