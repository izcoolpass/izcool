import { z } from "zod";
import { textParam, type SearchParams } from "@/shared/kernel/search-params";

/** Text search over a store's addresses (name, street, bairro, city). Pure. */

/** Below this many addresses the page shows no search box. */
export const LOCATION_SEARCH_MIN = 5;

export interface SearchableLocation {
  label: string;
  address: string;
  neighborhood: string | null;
  city: string;
}

const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function filterLocations<T extends SearchableLocation>(locations: readonly T[], q: string): T[] {
  const needle = fold(q.trim());
  if (needle === "") return [...locations];
  return locations.filter((l) => fold([l.label, l.address, l.neighborhood ?? "", l.city].join(" ")).includes(needle));
}

const searchSchema = z.object({ q: textParam(80) });

/** The addresses page's `?q=`: trimmed, at most 80 characters, "" when missing or malformed. */
export function parseLocationSearch(params: SearchParams): string {
  return searchSchema.parse(params).q;
}
