import "server-only";
import { sql } from "drizzle-orm";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { executorOf } from "@/shared/infrastructure/db/executor";
import type { AuditChainReader } from "../application/audit-chain";

/** Upper bound for the scan: a slow check must fail the card, not hold the admin page. */
const TIMEOUT_MS = 8000;

/**
 * Runs `app_private.verify_audit_chain()` as the table owner (the function is SECURITY DEFINER and
 * not callable by sessions). It returns the `seq` of the first broken row, or null when the chain from
 * the latest purge anchor to the end is intact. The use case checks the viewer BEFORE this runs.
 */
export const auditChainReader: AuditChainReader = {
  verify: () =>
    withSystemTransaction({ actorAccountId: null, purpose: "audit chain: verify" }, async (tx) => {
      const db = executorOf(tx);
      await db.execute(sql`select set_config('statement_timeout', ${String(TIMEOUT_MS)}, true)`);
      const [row] = await db.execute<Record<string, unknown>>(sql`select app_private.verify_audit_chain() as broken`);
      return row?.broken === null || row?.broken === undefined ? null : Number(row.broken);
    }),
};
