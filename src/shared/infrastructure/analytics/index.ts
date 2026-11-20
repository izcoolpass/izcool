import "server-only";
import { after } from "next/server";
import { PostHog } from "posthog-node";
import type { Analytics } from "@/shared/domain/analytics";
import { serverEnv } from "@/shared/infrastructure/env";
import { noopAnalytics } from "./noop";
import { posthogAnalytics } from "./posthog";

let cached: Analytics | undefined;

/** Inside a request the send runs after the response (`after`); anywhere else it starts at once. */
function afterResponse(inner: ReturnType<typeof posthogAnalytics>): Analytics {
  return {
    track: (event, props) => {
      try {
        after(() => {
          inner.track(event, props);
          return inner.settled();
        });
      } catch {
        inner.track(event, props);
      }
    },
  };
}

/** Product analytics (PostHog EU) when `NEXT_PUBLIC_POSTHOG_KEY` is set; a no-op otherwise. One client per instance. */
export function analytics(): Analytics {
  if (!cached) {
    const { NEXT_PUBLIC_POSTHOG_KEY: key, POSTHOG_HOST: host } = serverEnv();
    // flushAt 1 / flushInterval 0: `captureImmediate` is used anyway; nothing may wait in a queue on a frozen instance.
    cached = key ? afterResponse(posthogAnalytics(new PostHog(key, { host, flushAt: 1, flushInterval: 0, requestTimeout: 2000, disableGeoip: true }))) : noopAnalytics;
  }
  return cached;
}

export { noopAnalytics } from "./noop";
