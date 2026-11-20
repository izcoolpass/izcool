import { RATE_LIMITS, type RateLimiter, type SecurityEventSink } from "@/modules/security";
import { fail, ok, type Result } from "@/shared/kernel/result";
import { networkReportCsv, type ReportUnit } from "../domain/network-csv";
import { networkViewQuery, REPORT_TIME_ZONE, type NetworkPeriod } from "../domain/network-report";

export interface NetworkReportDeps {
  /** The viewer's units with counters for the period (RLS-scoped read). */
  units(viewer: { accountId: string }, period: NetworkPeriod): Promise<readonly ReportUnit[]>;
  limiter: RateLimiter;
  events: SecurityEventSink;
  now: () => Date;
}

export interface NetworkReportViewer {
  accountId: string;
  requestIp: string | null;
}

/** "2026-10-19" in the report's time zone, for the file name. */
function isoDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: REPORT_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** D94 — the network panel as a CSV file, for the period on screen. Rate-limited per account. */
export async function networkReport(deps: NetworkReportDeps, viewer: NetworkReportViewer, raw: Record<string, string | undefined>): Promise<Result<{ filename: string; csv: string }>> {
  const { periodo } = networkViewQuery.parse(raw);
  const verdict = await deps.limiter.hit([{ rule: RATE_LIMITS.networkReportAccount, key: viewer.accountId }]);
  if (!verdict.allowed) {
    await deps.events.record({ kind: "rate_limit.network_report", severity: "warning", statusCode: 429, actorAccountId: viewer.accountId, ip: viewer.requestIp });
    return fail("RATE_LIMITED", { retryAfterSeconds: verdict.retryAfterSeconds });
  }
  const units = await deps.units(viewer, periodo);
  return ok({ filename: `relatorio-rede-${periodo}-${isoDay(deps.now())}.csv`, csv: networkReportCsv(units, periodo) });
}
