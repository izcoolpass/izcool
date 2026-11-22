import "server-only";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { executorOf } from "@/shared/infrastructure/db/executor";
import type { SecurityReads } from "../application/views";
import { filterOptionsSql, listAuditLogsSql, listSecurityEventsSql, securityEventSql, securitySummarySql } from "./events-sql";

/**
 * Reads the event table and the audit chain as the table owner: both are super-admin data and have no
 * user-scoped equivalent (RLS would hide them from everyone else). The use cases in
 * `application/views.ts` check the viewer BEFORE any method here runs.
 */
const read = <T>(purpose: string, work: (tx: ReturnType<typeof executorOf>) => Promise<T>) =>
  withSystemTransaction({ actorAccountId: null, purpose }, (tx) => work(executorOf(tx)));

export const securityReads: SecurityReads = {
  events: (filters, limit) => read("security events: list", (tx) => listSecurityEventsSql(tx, filters, limit)),
  event: (id) => read("security events: detail", (tx) => securityEventSql(tx, id)),
  audit: (filters, limit) => read("audit logs: list", (tx) => listAuditLogsSql(tx, filters, limit)),
  options: () => read("security filters: options", (tx) => filterOptionsSql(tx)),
  summary: () => read("security summary", (tx) => securitySummarySql(tx)),
};
