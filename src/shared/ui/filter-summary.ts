/** One filter as the collapsed header shows it. */
export interface FilterSummaryItem {
  /** Readable text, e.g. "Gravidade: Crítico" or "Últimos 7 dias". */
  text: string;
  /** True when the value differs from the page default (or is set at all, for free-text filters). */
  active: boolean;
  /** Shown even when it is the default (the period, so the reader knows the window). */
  always?: boolean;
}

/** "Últimos 7 dias · Gravidade: Todas": the always-shown items plus the active ones, in order. */
export function summarizeFilters(items: readonly FilterSummaryItem[]): string {
  return items
    .filter((i) => i.always || i.active)
    .map((i) => i.text)
    .join(" · ");
}

/** True when some filter goes beyond the defaults: the panel then starts expanded. */
export function hasActiveFilters(items: readonly FilterSummaryItem[]): boolean {
  return items.some((i) => i.active);
}
