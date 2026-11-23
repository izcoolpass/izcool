import "server-only";
import { unstable_cache, updateTag } from "next/cache";
import { fail, ok, type Result } from "@/shared/kernel/result";
import { auditChainStatus, type AuditChainStatus } from "../application/audit-chain";
import type { SecurityViewer } from "../application/views";
import { auditChainReader } from "./privileged-audit-chain";

export const AUDIT_CHAIN_TAG = "audit-chain-status";
const REVALIDATE_SECONDS = 600;

/**
 * The full chain scan is costly, so its result is cached for 10 minutes (shared by every admin).
 * The viewer is checked BEFORE the cache is read, so the cached value never reaches a non-admin.
 */
const cachedStatus = unstable_cache(
  async (): Promise<AuditChainStatus> => {
    const result = await auditChainStatus(auditChainReader, { accountId: "system", isSuperAdmin: true });
    if (!result.success) throw new Error(`audit chain check refused: ${result.error.code}`);
    return result.data;
  },
  ["audit-chain-status"],
  { revalidate: REVALIDATE_SECONDS, tags: [AUDIT_CHAIN_TAG] },
);

/** The last known result (at most 10 minutes old; a miss runs the check once). Super admin only. */
export async function lastAuditChainStatus(viewer: SecurityViewer): Promise<Result<AuditChainStatus>> {
  if (!viewer.isSuperAdmin) return fail("FORBIDDEN");
  return ok(await cachedStatus());
}

/** "Conferir agora": drops the cached result so the page render that follows runs the check. Super admin only. */
export function requestAuditChainCheck(viewer: SecurityViewer): Result<null> {
  if (!viewer.isSuperAdmin) return fail("FORBIDDEN");
  updateTag(AUDIT_CHAIN_TAG);
  return ok(null);
}
