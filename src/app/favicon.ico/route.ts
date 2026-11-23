import { brandSlotFor } from "@/modules/brand";
import { serverEnv } from "@/shared/infrastructure/env";
import { requestHostKind } from "@/shared/infrastructure/http/request-host";
import { brandIconResponse } from "../_shell/brand-icon-response";

/**
 * D131 — browsers still ask for `/favicon.ico` on their own. It answers with the 32 px icon of the slot of THIS address
 * (a PNG body: every current browser sniffs the real type). The proxy matcher skips this path, so the host is read here.
 */
// Per request: the answer depends on the host, and at build time (Vercel) the server env does not exist yet.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const env = serverEnv();
  const slot = brandSlotFor(requestHostKind(request.headers, env, new URL(request.url).hostname), env.APP_ENV);
  return brandIconResponse({ slot, size: "32" });
}
