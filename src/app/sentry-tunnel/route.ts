// Sentry's managed tunnel on Vercel (@sentry/nextjs ≥ 11.14). Without this typed file the plugin writes
// an untyped `route.js` here during the Vercel build, which fails `next build` type checking. It forwards
// Sentry envelopes for the server DSN only and drops request headers (no cookies reach Sentry).
export { POST } from "@sentry/nextjs/tunnel";
