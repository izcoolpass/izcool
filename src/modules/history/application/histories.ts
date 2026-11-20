import { RATE_LIMITS } from "@/modules/security";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { memberHistoryQuery, PAGE_SIZE_MEMBER, PAGE_SIZE_STORE, parsePeriod, storeHistoryQuery, todayIn, type Period } from "../domain/period";
import { EXPORT_MAX_ROWS, storeHistoryCsv, storeHistoryFilename } from "../domain/store-csv";
import type { MemberHistory, StoreFilters, StoreHistory, UseStatus } from "../domain/types";
import type { HistoryDeps, MemberViewer, StoreViewer } from "./ports";

type Raw = Record<string, string | undefined>;

const pageCount = (listed: number, size: number) => Math.max(1, Math.ceil(listed / size));

/** US9.1 — the member's uses, newest first, with the total saved on top. Only the card in use (never a dependent's). */
export async function memberHistory(deps: HistoryDeps, viewer: MemberViewer, raw: Raw): Promise<Result<{ history: MemberHistory; page: number; pageCount: number }>> {
  if (!viewer.card) return fail("NOT_FOUND");
  const query = memberHistoryQuery.safeParse(raw);
  if (!query.success) return failFromZod(query.error);
  const history = await deps.store.memberUses(viewer, viewer.card, PAGE_SIZE_MEMBER, (query.data.pagina - 1) * PAGE_SIZE_MEMBER);
  return ok({ history, page: query.data.pagina, pageCount: pageCount(history.listed, PAGE_SIZE_MEMBER) });
}

function storeFilters(deps: HistoryDeps, raw: Raw) {
  const query = storeHistoryQuery.safeParse(raw);
  if (!query.success) return { ok: false, error: failFromZod(query.error) } as const;
  const period: Period = parsePeriod({ de: query.data.de, ate: query.data.ate }, todayIn(deps.defaultTimeZone, deps.now()), deps.defaultTimeZone);
  const status: UseStatus | undefined = query.data.situacao;
  const filters: StoreFilters = { from: period.from, to: period.to, timeZone: period.timeZone, status };
  return { ok: true, period, status, page: query.data.pagina, filters } as const;
}

/** US9.2 — the store's uses in a range, with the summary of the whole range on top. */
export async function storeHistory(
  deps: HistoryDeps, viewer: StoreViewer, raw: Raw,
): Promise<Result<{ history: StoreHistory; period: Period; status: UseStatus | undefined; page: number; pageCount: number }>> {
  if (!viewer.partnerId) return fail("NOT_FOUND");
  const parsed = storeFilters(deps, raw);
  if (!parsed.ok) return parsed.error;
  const history = await deps.store.storeUses(viewer, viewer.partnerId, parsed.filters, PAGE_SIZE_STORE, (parsed.page - 1) * PAGE_SIZE_STORE);
  return ok({ history, period: parsed.period, status: parsed.status, page: parsed.page, pageCount: pageCount(history.listed, PAGE_SIZE_STORE) });
}

/** US9.2 — the same filters as a spreadsheet: the newest {@link EXPORT_MAX_ROWS} rows, 10 downloads per 5 minutes per account. */
export async function storeHistoryExport(deps: HistoryDeps, viewer: StoreViewer, raw: Raw): Promise<Result<{ filename: string; csv: string }>> {
  if (!viewer.partnerId) return fail("NOT_FOUND");
  const parsed = storeFilters(deps, raw);
  if (!parsed.ok) return parsed.error;
  const verdict = await deps.limiter.hit([{ rule: RATE_LIMITS.historyExportAccount, key: viewer.accountId }]);
  if (!verdict.allowed) {
    await deps.events.record({ kind: "rate_limit.history_export", severity: "warning", statusCode: 429, actorAccountId: viewer.accountId, ip: viewer.requestIp });
    return fail("RATE_LIMITED", { retryAfterSeconds: verdict.retryAfterSeconds });
  }
  // One row more than the file carries: that is how "there is more" is known without counting twice.
  const { rows } = await deps.store.storeUses(viewer, viewer.partnerId, parsed.filters, EXPORT_MAX_ROWS + 1, 0);
  const truncated = rows.length > EXPORT_MAX_ROWS;
  return ok({ filename: storeHistoryFilename(parsed.period.from, parsed.period.to), csv: storeHistoryCsv(rows.slice(0, EXPORT_MAX_ROWS), truncated) });
}
