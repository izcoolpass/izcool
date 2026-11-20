import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { NETWORK_PERIODS, REPORT_TIME_ZONE, type NetworkPeriod } from "../domain/network-report";

export const n = (v: unknown) => Number(v ?? 0);

/** Start of the period: N days back, or the first day of this month in the report's time zone. */
export function periodStart(period: NetworkPeriod): SQL {
  const days = NETWORK_PERIODS[period].days;
  return days === null
    ? sql`(date_trunc('month', now() at time zone ${REPORT_TIME_ZONE}) at time zone ${REPORT_TIME_ZONE})`
    : sql`(now() - make_interval(days => ${days}))`;
}

/** The viewer's network schools (RLS reads them; the filter keeps a super admin to their own networks). */
export const NETWORK_SCHOOL_IDS = sql`(select id from app.schools where network_id in (select app.administered_network_ids()))`;
