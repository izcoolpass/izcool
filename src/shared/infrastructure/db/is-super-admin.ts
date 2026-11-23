import { sql } from "drizzle-orm";
import type { SqlExecutor } from "./executor";

/** Inside the caller's transaction: is this account an active super admin? The use case checks too; the mutation re-checks here. */
export async function isSuperAdminSql(tx: SqlExecutor, accountId: string): Promise<boolean> {
  const rows = await tx.execute(sql`
    select 1 from app.role_assignments where account_id = ${accountId}::uuid and role = 'super_admin' and status = 'active' limit 1`);
  return rows.length > 0;
}
