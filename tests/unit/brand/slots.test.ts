import { describe, expect, it } from "vitest";
import { BRAND_SIZES, DEFAULT_ICON_PATH, brandIconUrl, brandSlotFor, isBrandSize, isBrandSlot, versionOfPrefix } from "@/modules/brand/domain/slots";
import { classifyHost, hostDecision } from "@/shared/config/hosts";

describe("icon slot of a request (D131)", () => {
  it("the test environment wins over every address", () => {
    for (const kind of ["app", "admin", "marketing", "other", "single"]) expect(brandSlotFor(kind, "test"), kind).toBe("test");
  });

  it("production and local follow the address", () => {
    expect(brandSlotFor("marketing", "production")).toBe("marketing");
    expect(brandSlotFor("admin", "production")).toBe("admin");
    expect(brandSlotFor("app", "production")).toBe("app");
    expect(brandSlotFor("single", "local")).toBe("app");
    expect(brandSlotFor("other", "production")).toBe("app");
  });

  it("is driven by the real host classification", () => {
    const config = { appUrl: "https://app.izcool.com.br", adminUrl: "https://admin.izcool.com.br", marketingUrl: "https://izcool.com.br", appEnv: "production" as const };
    expect(brandSlotFor(classifyHost("admin.izcool.com.br", config), "production")).toBe("admin");
    expect(brandSlotFor(classifyHost("www.izcool.com.br", config), "production")).toBe("marketing");
    expect(brandSlotFor(classifyHost("app.izcool.com.br", config), "production")).toBe("app");
  });

  it("validates slot and size names", () => {
    expect(isBrandSlot("test")).toBe(true);
    expect(isBrandSlot("../etc")).toBe(false);
    expect(isBrandSize("maskable")).toBe(true);
    expect(isBrandSize("64")).toBe(false);
  });

  it("builds immutable URLs from the upload id and has a shipped default for every size", () => {
    expect(brandIconUrl("app", "32")).toBe("/icons/default/icon-32.png");
    expect(brandIconUrl("test", "maskable", null)).toBe("/icons/maskable-512.png");
    expect(brandIconUrl("admin", "192", "abc")).toBe("/api/brand-icon/admin/192?v=abc");
    expect(versionOfPrefix("brand/test/0f0e")).toBe("0f0e");
    for (const size of BRAND_SIZES) expect(DEFAULT_ICON_PATH[size]).toMatch(/^\/icons\//);
  });
});

describe("icon and site-image routes pass on every address (D130, D131)", () => {
  const send = (kind: Parameters<typeof hostDecision>[0], path: string) =>
    hostDecision(kind, path, "production", "https://admin.izcool.com.br", "", "https://izcool.com.br", "https://app.izcool.com.br");

  it("marketing, admin and app hosts let the icon and image routes through", () => {
    for (const path of ["/api/brand-icon/marketing/32", "/api/site-assets/og-x.jpg"]) {
      expect(send("marketing", path), path).toEqual({ action: "next" });
      expect(send("admin", path), path).toEqual({ action: "next" });
      expect(send("app", path), path).toEqual({ action: "next" });
    }
    expect(send("marketing", "/favicon.ico")).toEqual({ action: "next" });
  });

  it("every other API path stays closed on the marketing and admin hosts", () => {
    expect(send("marketing", "/api/logos/x/y")).toEqual({ action: "notFound" });
    expect(send("admin", "/api/logos/x/y")).toEqual({ action: "notFound" });
  });
});
