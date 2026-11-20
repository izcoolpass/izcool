import { describe, expect, it } from "vitest";
import { buildCsp, generateNonce } from "@/shared/infrastructure/http/csp";

describe("buildCsp", () => {
  const base = { nonce: "abc123" };

  it("enforces nonce scripts without unsafe-eval or unsafe-inline in production", () => {
    const csp = buildCsp({ ...base, isDev: false });
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("allows images only from the app itself (INPUT-5)", () => {
    const csp = buildCsp({ ...base, isDev: false });
    expect(csp).toContain("img-src 'self' blob: data:;");
    expect(csp).not.toContain("supabase.co");
  });

  it("adds unsafe-eval only in development", () => {
    expect(buildCsp({ ...base, isDev: true })).toContain("'unsafe-eval'");
  });

  it("generates unique nonces", () => {
    expect(generateNonce()).not.toBe(generateNonce());
  });
});
