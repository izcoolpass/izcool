import { describe, expect, it } from "vitest";
import { hasActiveFilters, summarizeFilters, type FilterSummaryItem } from "@/shared/ui/filter-summary";

const defaults: FilterSummaryItem[] = [
  { text: "Últimos 7 dias", active: false, always: true },
  { text: "Gravidade: Todas", active: false, always: true },
  { text: "Escola: Todas", active: false },
];

describe("filter summary", () => {
  it("shows the always-on items and hides inactive ones", () => {
    expect(summarizeFilters(defaults)).toBe("Últimos 7 dias · Gravidade: Todas");
    expect(hasActiveFilters(defaults)).toBe(false);
  });

  it("adds active filters in order and flags the panel to open", () => {
    const items = [defaults[0]!, { text: "Gravidade: Crítico", active: true, always: true }, { text: "Escola: Centro", active: true }];
    expect(summarizeFilters(items)).toBe("Últimos 7 dias · Gravidade: Crítico · Escola: Centro");
    expect(hasActiveFilters(items)).toBe(true);
  });

  it("is empty with no items", () => {
    expect(summarizeFilters([])).toBe("");
    expect(hasActiveFilters([])).toBe(false);
  });
});
