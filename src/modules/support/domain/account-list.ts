import { z } from "zod";

export const ACCOUNTS_PAGE_SIZE = 25;
const MAX_FILTER = 120;

/** Query string of the account list: `pagina` is clamped later against the real total; `q` never carries a CPF back to the page. */
export const accountListQuery = z.object({
  pagina: z.coerce.number().int().min(1).max(100_000).catch(1),
  q: z.string().max(MAX_FILTER).catch("").transform((v) => v.trim()),
});
export type AccountListQuery = z.infer<typeof accountListQuery>;

/** Parses raw search params (an array value takes its first item); garbage falls back to page 1 and no filter. */
export function parseAccountListQuery(params: Record<string, string | string[] | undefined>): AccountListQuery {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return accountListQuery.parse({ pagina: first(params.pagina), q: first(params.q) ?? "" });
}

export interface PageWindow {
  page: number;
  pageCount: number;
  offset: number;
}

/** Clamps the requested page into 1..pageCount (an empty list still has one page) and gives the SQL offset. */
export function pageWindow(total: number, requested: number, size: number = ACCOUNTS_PAGE_SIZE): PageWindow {
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, Math.trunc(requested) || 1), pageCount);
  return { page, pageCount, offset: (page - 1) * size };
}
