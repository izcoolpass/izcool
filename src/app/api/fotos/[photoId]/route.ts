import { requireActor } from "@/modules/identity";
import { membershipDeps, photoFile, photoViewer } from "@/modules/membership";

/**
 * D90 — a member photo from the private bucket, for a card holder (own card) or school staff (own
 * school). Access is checked on every request; the answer may be kept by THIS browser only
 * (`private`), and the URL never changes for the same photo. Errors use the Result envelope.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/fotos/[photoId]">) {
  const actor = await requireActor(["membro", "escola"]);
  const result = await photoFile(membershipDeps(), photoViewer(actor), await params);
  if (!result.success) {
    const limited = result.error.code === "RATE_LIMITED";
    return Response.json(result, {
      status: limited ? 429 : 404,
      headers: { "Cache-Control": "private, no-store", ...(limited ? { "Retry-After": String(result.error.retryAfterSeconds ?? 60) } : {}) },
    });
  }
  return new Response(result.data.webp, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": `private, max-age=${result.data.cacheSeconds}, immutable`,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
