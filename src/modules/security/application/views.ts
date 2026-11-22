import { z } from "zod";
import { fail, ok, type Result } from "@/shared/kernel/result";
import type { SearchParams } from "@/shared/kernel/search-params";
import { PAGE_SIZE, parseAuditFilters, parseSecurityFilters, type AuditFilters, type SecurityFilters } from "../domain/filters";
import type { AuditList, AuditRow, FilterOptions, SecurityEventDetail, SecurityEventList, SecurityEventRow, SecuritySummary } from "./read-models";

/** Only the super admin profile reads events and the audit chain (D118). */
export interface SecurityViewer {
  accountId: string;
  isSuperAdmin: boolean;
}

/** Read side: every method is one round trip with joins, never a query per row. */
export interface SecurityReads {
  /** Up to `limit` rows (the use case asks for one extra to know whether a next page exists). */
  events(filters: SecurityFilters, limit: number): Promise<SecurityEventRow[]>;
  event(id: string): Promise<SecurityEventDetail | null>;
  audit(filters: AuditFilters, limit: number): Promise<AuditRow[]>;
  options(): Promise<FilterOptions>;
  summary(): Promise<SecuritySummary>;
}

const idSchema = z.uuid();

export async function listSecurityEvents(reads: SecurityReads, viewer: SecurityViewer, params: SearchParams): Promise<Result<SecurityEventList>> {
  if (!viewer.isSuperAdmin) return fail("FORBIDDEN");
  const filters = parseSecurityFilters(params);
  const [fetched, options] = await Promise.all([reads.events(filters, PAGE_SIZE + 1), reads.options()]);
  const rows = fetched.slice(0, PAGE_SIZE);
  const last = rows.at(-1);
  return ok({ filters, rows, options, nextCursor: fetched.length > PAGE_SIZE && last ? last.id : null });
}

export async function securityEventDetail(reads: SecurityReads, viewer: SecurityViewer, id: string): Promise<Result<SecurityEventDetail>> {
  if (!viewer.isSuperAdmin) return fail("FORBIDDEN");
  if (!idSchema.safeParse(id).success) return fail("NOT_FOUND");
  const event = await reads.event(id);
  return event ? ok(event) : fail("NOT_FOUND");
}

export async function listAuditLogs(reads: SecurityReads, viewer: SecurityViewer, params: SearchParams): Promise<Result<AuditList>> {
  if (!viewer.isSuperAdmin) return fail("FORBIDDEN");
  const filters = parseAuditFilters(params);
  const [fetched, options] = await Promise.all([reads.audit(filters, PAGE_SIZE + 1), reads.options()]);
  const rows = fetched.slice(0, PAGE_SIZE);
  const last = rows.at(-1);
  return ok({ filters, rows, options, nextCursor: fetched.length > PAGE_SIZE && last ? last.seq : null });
}

export async function securitySummary(reads: SecurityReads, viewer: SecurityViewer): Promise<Result<SecuritySummary>> {
  if (!viewer.isSuperAdmin) return fail("FORBIDDEN");
  return ok(await reads.summary());
}
