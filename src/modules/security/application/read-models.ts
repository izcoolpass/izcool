import type { AuditFilters, SecurityFilters, Severity } from "../domain/filters";

/** Who did it: name and e-mail of the account (shown to the super admin only), or null for the system. */
export interface ActorRef {
  id: string;
  name: string;
  email: string;
}

export interface SecurityEventRow {
  id: string;
  firstSeenAt: string;
  lastSeenAt: string;
  kind: string;
  severity: Severity;
  statusCode: number | null;
  method: string | null;
  path: string | null;
  occurrences: number;
  digest: string | null;
  actor: ActorRef | null;
  schoolName: string | null;
  partnerName: string | null;
}

export interface SecurityEventDetail extends SecurityEventRow {
  ip: string | null;
  userAgent: string | null;
  message: string | null;
  metadata: Record<string, unknown>;
  resolvedAt: string | null;
}

export interface AuditRow {
  id: string;
  /** Position in the hash chain (bigint as text); the keyset cursor. */
  seq: string;
  createdAt: string;
  action: string;
  entity: string;
  entityId: string | null;
  justification: string | null;
  before: unknown;
  after: unknown;
  actor: ActorRef | null;
  schoolName: string | null;
  partnerName: string | null;
}

export interface NamedOption {
  id: string;
  name: string;
}

export interface FilterOptions {
  schools: NamedOption[];
  partners: NamedOption[];
}

export interface Page<Row> {
  rows: Row[];
  /** Pass as `cursor` to get the next page; null on the last one. */
  nextCursor: string | null;
}

export interface SecurityEventList extends Page<SecurityEventRow> {
  filters: SecurityFilters;
  options: FilterOptions;
}

export interface AuditList extends Page<AuditRow> {
  filters: AuditFilters;
  options: FilterOptions;
}

/** Admin home cards. */
export interface SecuritySummary {
  /** Occurrences of `app.error` in the last 24 hours. */
  errors24h: number;
  /** Occurrences of critical events in the last 7 days. */
  critical7d: number;
}
