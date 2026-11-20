import type { Analytics } from "@/shared/domain/analytics";

/** Used when no PostHog key is configured (local, CI, tests): events go nowhere. */
export const noopAnalytics: Analytics = { track: () => undefined };
