import { sql } from "drizzle-orm";
import { database } from "@/shared/infrastructure/db/connection";
import { serverEnv } from "@/shared/infrastructure/env";
import { checkHealth } from "@/shared/infrastructure/health/health-check";
import { log } from "@/shared/infrastructure/logger";
import { fail } from "@/shared/kernel/result";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" } as const;
const PING_TIMEOUT_MS = 3000;

/**
 * Uptime monitors hit this every few minutes: 200 when the app can reach its database, 503 otherwise.
 * Public and deliberately not rate limited: the limiter lives in the same database, so it would add
 * a write per probe and fail together with the thing being checked.
 */
export async function GET() {
  try {
    const env = serverEnv();
    const result = await checkHealth({
      ping: () => database().execute(sql`select 1`),
      timeoutMs: PING_TIMEOUT_MS,
      commit: env.VERCEL_GIT_COMMIT_SHA,
      env: env.APP_ENV,
      onFailure: (error) => log.error("health check failed", {}, error),
    });
    return Response.json(result, { status: result.success ? 200 : 503, headers: NO_STORE });
  } catch (error) {
    log.error("health check could not start", {}, error);
    return Response.json(fail("UNAVAILABLE"), { status: 503, headers: NO_STORE });
  }
}
