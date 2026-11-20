import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as ProxySession from "@/shared/infrastructure/supabase/proxy-session";

const env = { APP_ENV: "test", MAINTENANCE_MODE: "off", MAINTENANCE_RETRY_AFTER: 600, MAINTENANCE_BYPASS_TOKEN: undefined, CSP_REPORT_URI: undefined };
const refresh = vi.fn(async () => []);

vi.mock("@/shared/infrastructure/env", () => ({ serverEnv: () => env }));
vi.mock("@/shared/infrastructure/supabase/proxy-session", async (original) => ({
  ...(await original<typeof ProxySession>()),
  refreshAuthCookies: refresh,
}));

const { proxy, config } = await import("@/proxy");

const PREFETCH = { "next-router-prefetch": "1", purpose: "prefetch" };
function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`https://app.test${path}`, { headers: { cookie: "sb-abc-auth-token=x", ...headers } });
}

describe("proxy (M3)", () => {
  beforeEach(() => {
    env.MAINTENANCE_MODE = "off";
    refresh.mockClear();
  });

  it("has no matcher escape hatch based on request headers", () => {
    expect(JSON.stringify(config.matcher)).not.toContain("missing");
  });

  it("leaves the Sentry tunnel and the PostHog proxy out of the pipeline, but not look-alike paths", () => {
    const pattern = new RegExp(`^${config.matcher[0] as string}$`);
    for (const path of ["/monitoring", "/monitoring/envelope", "/ingest/e", "/ingest/static/array.js"]) expect(pattern.test(path), path).toBe(false);
    for (const path of ["/monitoringx", "/ingestao", "/escola", "/api/health", "/"]) expect(pattern.test(path), path).toBe(true);
  });

  it("applies the security headers to prefetches, without the Auth refresh", async () => {
    const response = await proxy(request("/escola", PREFETCH));
    expect(response.headers.get("Content-Security-Policy")).toContain("'nonce-");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(refresh).not.toHaveBeenCalled();

    await proxy(request("/escola"));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("never forwards a client-sent x-pathname or x-nonce", async () => {
    const response = await proxy(request("/escola", { ...PREFETCH, "x-pathname": "/forjado", "x-nonce": "forjado" }));
    expect(response.headers.get("x-middleware-request-x-pathname")).toBe("/escola");
    expect(response.headers.get("x-middleware-request-x-nonce")).not.toBe("forjado");
  });

  it("keeps the maintenance gate for prefetches", async () => {
    env.MAINTENANCE_MODE = "on";
    const response = await proxy(request("/escola", PREFETCH));
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("600");
  });
});
