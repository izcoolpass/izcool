import "server-only";
import { log } from "@/shared/infrastructure/logger";
import { authClient } from "@/shared/infrastructure/supabase/server-auth";
import type { EnrollmentStart, MfaFactor, MfaSession, VerifyOutcome } from "../application/ports";

const FRIENDLY_NAME = "izcool pass";
const SVG_PREFIX = "data:image/svg+xml;utf-8,";

/**
 * Auth-js returns the QR code as `data:image/svg+xml;utf-8,<svg ...>` with the markup unescaped. A raw
 * `#` or `<` in a data URI is fragile, so the markup is taken out and encoded again.
 */
export function qrDataUri(qrCode: string): string {
  const svg = qrCode.startsWith(SVG_PREFIX) ? qrCode.slice(SVG_PREFIX.length) : qrCode;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function asFactor(factor: { id: string; created_at: string }): MfaFactor {
  return { id: factor.id, createdAt: factor.created_at };
}

/**
 * Supabase Auth MFA through the request's own cookie-bound client: a successful verify returns a new
 * session (aal2) that the client writes back to the response cookies. TOTP only.
 */
export const supabaseMfaSession: MfaSession = {
  async factors() {
    const client = await authClient();
    const { data, error } = await client.auth.mfa.listFactors();
    if (error || !data) {
      log.warn("mfa: listing factors failed", { code: error?.code ?? "unknown" });
      return null;
    }
    const totp = data.all.filter((factor) => factor.factor_type === "totp");
    return {
      verified: totp.filter((factor) => factor.status === "verified").map(asFactor),
      unverified: totp.filter((factor) => factor.status === "unverified").map(asFactor),
    };
  },

  async removeUnverified(factorId) {
    const client = await authClient();
    const { error } = await client.auth.mfa.unenroll({ factorId });
    if (error) log.warn("mfa: removing an unfinished factor failed", { code: error.code ?? "unknown" });
    return !error;
  },

  async enroll(): Promise<EnrollmentStart | null> {
    const client = await authClient();
    const { data, error } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: FRIENDLY_NAME, issuer: FRIENDLY_NAME });
    if (error || !data) {
      log.warn("mfa: enrollment failed", { code: error?.code ?? "unknown" });
      return null;
    }
    return { factorId: data.id, qrSrc: qrDataUri(data.totp.qr_code), secret: data.totp.secret };
  },

  async verify(factorId, code): Promise<VerifyOutcome> {
    const client = await authClient();
    const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code });
    if (!error) return "ok";
    if (error.code === "mfa_verification_failed") return "invalid";
    log.warn("mfa: verification did not run", { code: error.code ?? "unknown", status: error.status });
    return "failed";
  },
};
