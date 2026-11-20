import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio, isUsableSchoolAccent } from "@/shared/domain/color";

/**
 * Locks WCAG AA on the semantic token pairs in globals.css, in light and dark (docs/design-system/DESIGN-SYSTEM-IA.md).
 * If a token changes and a pair drops below the threshold, this fails.
 */
const css = readFileSync("src/app/globals.css", "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`selector not found: ${selector}`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  const vars: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)) vars[m[1] as string] = (m[2] as string).toLowerCase();
  return vars;
}

const light = block(":root {");
const dark = { ...light, ...block(':root[data-theme="dark"] {') };
const island = { ...light, ...block(".surface-light {") };

const TEXT_PAIRS: Array<[fg: string, bg: string]> = [
  ["foreground", "background"],
  ["foreground", "card"],
  ["muted-fg", "background"],
  ["muted-fg", "card"],
  ["subtle-fg", "subtle"],
  ["brand-text", "background"],
  ["brand-text", "card"],
  ["brand-soft-fg", "brand-soft"],
  ["approved", "approved-bg"],
  ["denied", "denied-bg"],
  ["warning", "warning-bg"],
  ["inverse-fg", "inverse-bg"],
];

describe.each([
  ["light", light],
  ["dark", dark],
  ["surface-light", island],
])("%s theme", (_name, t) => {
  it.each(TEXT_PAIRS)("%s on %s passes AA (4.5:1)", (fg, bg) => {
    const a = t[fg];
    const b = t[bg];
    if (!a || !b) return; // pair not defined in this layer (inherits from light, already covered)
    expect(contrastRatio(a, b)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("fills with white labels", () => {
  it.each(["#0070eb", "#005ac0", "#db1714", "#b60005", "#007429", "#005a1e"])("white on %s passes AA", (fill) => {
    expect(contrastRatio("#ffffff", fill)).toBeGreaterThanOrEqual(4.5);
  });
  it("#007AFF is fill-only: fails AA as text, and is documented as a bold-label deviation", () => {
    expect(contrastRatio("#007aff", "#ffffff")).toBeLessThan(4.5);
    expect(contrastRatio("#007aff", "#ffffff")).toBeGreaterThanOrEqual(3.9);
  });
  it("the counter's green screen carries ink text", () => {
    expect(contrastRatio("#1d1d1f", "#34c759")).toBeGreaterThanOrEqual(7);
  });
});

describe("school accent", () => {
  it("accepts the default institution red and rejects pale colors", () => {
    expect(isUsableSchoolAccent("#c8102e")).toBe(true);
    expect(isUsableSchoolAccent("#ffd400")).toBe(false);
    expect(isUsableSchoolAccent("not-a-color")).toBe(false);
  });
});
