import { counterActor, counterDeps, counterPhotoFile } from "@/modules/counter";
import { requireActor } from "@/modules/identity";

/**
 * D104 — a member photo for the counter: needs the store's session, a live shift of the attendant
 * the link was signed for, an unexpired link and a database check. Never cached, never shared.
 * It lives under /parceiro/balcao because the shift cookie is only sent inside its path (/parceiro);
 * the route-access map covers it through the /parceiro area rule, and requireActor checks it here.
 */
export async function GET(_request: Request, { params }: RouteContext<"/parceiro/balcao/foto/[token]">) {
  const actor = counterActor(await requireActor("parceiro"));
  const { token } = await params;
  const result = await counterPhotoFile(counterDeps(), actor, token);
  if (!result.success) return Response.json(result, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  return new Response(result.data.webp, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
