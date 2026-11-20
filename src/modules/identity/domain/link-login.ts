/**
 * Setting a password without the current one is acceptable only in a session that was JUST born
 * from an emailed link (invite, recovery, magic link) — V03. Anyone holding an unlocked phone with
 * an older session must not be able to lock the owner out.
 */
export const LINK_LOGIN_WINDOW_SECONDS = 30 * 60;

const LINK_METHODS = new Set(["otp", "recovery", "magiclink", "invite", "email"]);

type AmrClaim = ReadonlyArray<{ method?: unknown; timestamp?: unknown } | string> | undefined;

/** True when the token's `amr` has a link-based login newer than the window. Claims must be verified. */
export function recentLinkLogin(amr: AmrClaim, nowSeconds: number, windowSeconds = LINK_LOGIN_WINDOW_SECONDS): boolean {
  if (!amr) return false;
  return amr.some(
    (entry) =>
      typeof entry === "object" &&
      typeof entry.method === "string" &&
      LINK_METHODS.has(entry.method) &&
      typeof entry.timestamp === "number" &&
      nowSeconds - entry.timestamp >= 0 &&
      nowSeconds - entry.timestamp <= windowSeconds,
  );
}
