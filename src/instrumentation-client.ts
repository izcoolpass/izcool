import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/shared/infrastructure/observability/sentry-options";

// Documented exception to "env only through serverEnv()": browser code cannot call it. Both values are
// public by design and inlined at build time (NEXT_PUBLIC_SENTRY_DSN, NEXT_PUBLIC_APP_ENV in env/schema.ts).
// No DSN → Sentry.init runs with `enabled: false` and does nothing. Events go to our own origin
// (/monitoring, see next.config.ts), so the CSP `connect-src 'self'` is unchanged.
Sentry.init(sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN || undefined, process.env.NEXT_PUBLIC_APP_ENV));

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
