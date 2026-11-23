import { brandIconResponse } from "../../../../_shell/brand-icon-response";

/** D131 — public icon of an address slot (`app`, `admin`, `test`, `marketing`) in one size (`32`, `180`, `192`, `512`, `maskable`). */
export async function GET(request: Request, { params }: RouteContext<"/api/brand-icon/[slot]/[size]">) {
  return brandIconResponse({ ...(await params), v: new URL(request.url).searchParams.get("v") });
}
