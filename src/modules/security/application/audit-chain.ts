import { fail, ok, type Result } from "@/shared/kernel/result";
import type { SecurityViewer } from "./views";

/** Result of one verification of the audit hash chain. `brokenAtSeq` is null when the chain is intact. */
export interface AuditChainStatus {
  intact: boolean;
  brokenAtSeq: number | null;
  /** ISO instant of the check. */
  checkedAt: string;
}

export interface AuditChainReader {
  /** The `seq` of the first row that breaks the chain, or null when intact. */
  verify(): Promise<number | null>;
}

/** Super admin only (D118). One SQL call; the clock is injected so the result is testable. */
export async function auditChainStatus(reader: AuditChainReader, viewer: SecurityViewer, now: () => Date = () => new Date()): Promise<Result<AuditChainStatus>> {
  if (!viewer.isSuperAdmin) return fail("FORBIDDEN");
  const brokenAtSeq = await reader.verify();
  return ok({ intact: brokenAtSeq === null, brokenAtSeq, checkedAt: now().toISOString() });
}
