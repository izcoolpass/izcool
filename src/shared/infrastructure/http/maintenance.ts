import { safeEqual, sha256Hex } from "../crypto/timing-safe";

export const MAINTENANCE_PATH = "/manutencao";
export const MAINTENANCE_BYPASS_COOKIE = "izcool_mbypass";
export const MAINTENANCE_QUERY_PARAM = "manutencao";

export type MaintenanceDecision =
  | { kind: "pass" }
  | { kind: "grant-bypass"; cookieValue: string; cleanUrl: URL }
  | { kind: "block"; retryAfterSeconds: number };

export interface MaintenanceInput {
  enabled: boolean;
  retryAfterSeconds: number;
  bypassToken: string | undefined;
  url: URL;
  bypassCookie: string | undefined;
}

/**
 * Pure maintenance gate. The bypass token (≥24 chars) is swapped for an HttpOnly cookie holding
 * its SHA-256, so the raw token never stays in the URL, history or Referer. All comparisons are
 * constant-time.
 */
export function decideMaintenance(input: MaintenanceInput): MaintenanceDecision {
  if (!input.enabled || input.url.pathname === MAINTENANCE_PATH) return { kind: "pass" };

  const token = input.bypassToken;
  if (token) {
    const expectedCookie = sha256Hex(token);
    if (input.bypassCookie && safeEqual(input.bypassCookie, expectedCookie)) return { kind: "pass" };

    const offered = input.url.searchParams.get(MAINTENANCE_QUERY_PARAM);
    if (offered && safeEqual(offered, token)) {
      const cleanUrl = new URL(input.url);
      cleanUrl.searchParams.delete(MAINTENANCE_QUERY_PARAM);
      return { kind: "grant-bypass", cookieValue: expectedCookie, cleanUrl };
    }
  }
  return { kind: "block", retryAfterSeconds: input.retryAfterSeconds };
}
