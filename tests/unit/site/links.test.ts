import { describe, expect, it } from "vitest";
import { DEMO_URL, SITE_PAGES, absoluteUrl, baseOfPath, resolveTarget } from "@/modules/site/domain/links";
import { OG_IMAGE, PAGE_META } from "@/modules/site/domain/seo";

const MARKETING = { base: "" as const, appOrigin: "https://app.izcool.com.br" };
const PREVIEW = { base: "/site" as const, appOrigin: "https://app.izcool.com.br" };

describe("resolveTarget (D124)", () => {
  it("uses clean paths on the marketing address and /site elsewhere", () => {
    expect(resolveTarget("site:/", MARKETING)).toEqual({ href: "/", external: false });
    expect(resolveTarget("site:/escolas", MARKETING)).toEqual({ href: "/escolas", external: false });
    expect(resolveTarget("site:/", PREVIEW)).toEqual({ href: "/site", external: false });
    expect(resolveTarget("site:/contato", PREVIEW)).toEqual({ href: "/site/contato", external: false });
  });

  it("sends the app links to the app address from the marketing address, and stays relative under /site", () => {
    expect(resolveTarget("app:/login", MARKETING)).toEqual({ href: "https://app.izcool.com.br/login", external: true });
    expect(resolveTarget("app:/ativar", MARKETING)).toEqual({ href: "https://app.izcool.com.br/ativar", external: true });
    expect(resolveTarget("app:/login", PREVIEW)).toEqual({ href: "/login", external: false });
  });

  it("always points the demo at its own address", () => {
    expect(resolveTarget("demo", MARKETING)).toEqual({ href: DEMO_URL, external: true });
    expect(resolveTarget("demo", PREVIEW).href).toBe("https://demo.izcool.com.br");
  });
});

describe("baseOfPath", () => {
  it("is /site only for the prefix, on a segment boundary", () => {
    for (const path of ["/site", "/site/alunos", "/site?x=1"]) expect(baseOfPath(path), path).toBe("/site");
    for (const path of ["/", "/alunos", "/sitemap.xml", "/siteX", "", null, undefined]) expect(baseOfPath(path), String(path)).toBe("");
  });
});

describe("absoluteUrl and the page metadata", () => {
  it("builds canonical addresses without double slashes", () => {
    expect(absoluteUrl("https://izcool.com.br/", "/")).toBe("https://izcool.com.br/");
    expect(absoluteUrl("https://izcool.com.br", "/lojas")).toBe("https://izcool.com.br/lojas");
    expect(absoluteUrl("https://teste.izcool.com.br", "/", "/site")).toBe("https://teste.izcool.com.br/site");
    expect(absoluteUrl("https://teste.izcool.com.br", "/alunos", "/site")).toBe("https://teste.izcool.com.br/site/alunos");
  });

  it("has a distinct title and a sentence-sized description for every page", () => {
    expect(Object.keys(PAGE_META).sort()).toEqual([...SITE_PAGES].sort());
    const titles = Object.values(PAGE_META).map((m) => m.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const { title, description } of Object.values(PAGE_META)) {
      expect(title.length).toBeLessThanOrEqual(60);
      expect(description.length).toBeGreaterThan(50);
      expect(description.length).toBeLessThanOrEqual(200);
      expect(`${title} ${description}`).not.toMatch(/R\$|\d+\s?%|desconto de/i);
    }
  });

  it("uses the kit's og-image at its size", () => {
    expect(OG_IMAGE).toMatchObject({ url: "/brand/og-image.png", width: 1200, height: 630 });
  });
});
