import { classifyHost, normalizeHost, type HostKind } from "@/shared/config/hosts";

interface HostEnv {
  APP_ENV: "local" | "test" | "production";
  NEXT_PUBLIC_SITE_URL: string;
  ADMIN_SITE_URL?: string | undefined;
  MARKETING_SITE_URL?: string | undefined;
}

/**
 * Host the client used (D119). Only the `Host` header is read, never `X-Forwarded-Host`: a client can
 * send the latter, while on Vercel `Host` is the domain the request arrived on. `fallback` is the
 * request URL's hostname (the only source in unit tests and non-HTTP callers).
 */
export function requestHostKind(headers: Headers, env: HostEnv, fallback?: string): HostKind {
  const host = normalizeHost(headers.get("host")) ?? normalizeHost(fallback);
  return classifyHost(host, { appUrl: env.NEXT_PUBLIC_SITE_URL, adminUrl: env.ADMIN_SITE_URL, marketingUrl: env.MARKETING_SITE_URL, appEnv: env.APP_ENV });
}
