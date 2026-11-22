import "server-only";
import { after } from "next/server";
import { rateLimiter, securityEvents } from "@/modules/security";
import { analytics } from "@/shared/infrastructure/analytics";
import { demoPassword } from "@/shared/infrastructure/crypto/demo-login";
import { digest } from "@/shared/infrastructure/crypto/pii";
import { isDemoMode, serverEnv } from "@/shared/infrastructure/env";
import { log } from "@/shared/infrastructure/logger";
import type { IdentityDeps } from "../application/deps";
import { privilegedAuthDirectory } from "./privileged-auth-directory";
import { privilegedIdentityStore } from "./privileged-identity-store";
import { loadSessionContext } from "./session-context-repo";
import { supabaseMailer } from "./supabase-mailer";
import { supabaseSession } from "./supabase-session";

/** Production composition of the identity use cases. Tests build their own with fakes. */
export function identityDeps(): IdentityDeps {
  const env = serverEnv();
  const secret = isDemoMode() ? env.DEMO_LOGIN_SECRET : undefined;
  return {
    session: supabaseSession,
    mailer: supabaseMailer,
    directory: privilegedAuthDirectory,
    store: { ...privilegedIdentityStore, sessionContext: loadSessionContext },
    limiter: rateLimiter,
    events: securityEvents,
    analytics: analytics(),
    demo: secret ? { passwordFor: (email) => demoPassword(secret, email) } : null,
    digest: (value, domain) => digest(value, serverEnv().PII_HMAC_KEY, domain),
    now: Date.now,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    defer: (task) => after(() => task().catch((e: unknown) => log.error("deferred identity task failed", {}, e))),
  };
}
