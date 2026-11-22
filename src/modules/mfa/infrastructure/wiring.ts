import "server-only";
import { randomBytes } from "node:crypto";
import { rateLimiter, securityEvents } from "@/modules/security";
import { digest } from "@/shared/infrastructure/crypto/pii";
import { serverEnv } from "@/shared/infrastructure/env";
import type { MfaDeps } from "../application/ports";
import { privilegedMfaAdmin } from "./privileged-mfa-admin";
import { privilegedMfaStore } from "./privileged-mfa-store";
import { supabaseMfaSession } from "./supabase-mfa-session";

/** Production composition of the MFA use cases. Tests build their own with fakes. */
export function mfaDeps(): MfaDeps {
  return {
    session: supabaseMfaSession,
    adminAuth: privilegedMfaAdmin,
    store: privilegedMfaStore,
    limiter: rateLimiter,
    events: securityEvents,
    digest: (code) => digest(code, serverEnv().PII_HMAC_KEY, "mfa_recovery"),
    randomBytes: (size) => randomBytes(size),
  };
}
