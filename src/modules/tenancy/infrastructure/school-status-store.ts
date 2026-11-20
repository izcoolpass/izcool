import "server-only";
import { sql } from "drizzle-orm";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import type { TenancyStore } from "../application/ports";
import { SCHOOL_TRANSITIONS, type SchoolStatus } from "../domain/school";

/** Status changes run as the super admin's own session: RLS (`schools_update`) re-checks the role. */
export const schoolStatusStore: Pick<TenancyStore, "setSchoolStatus"> = {
  async setSchoolStatus(schoolId, status, reason, actor) {
    return withUserTransaction({ accountId: actor.accountId, requestIp: actor.requestIp ?? undefined }, async (tx) => {
      const [current] = await tx.execute<{ status: SchoolStatus }>(sql`select status from app.schools where id = ${schoolId} for update`);
      if (!current) return "not_found" as const;
      if (!SCHOOL_TRANSITIONS[current.status].includes(status)) return "invalid_transition" as const;
      const updated = await tx.execute(sql`update app.schools set status = ${status}::app.school_status where id = ${schoolId} returning id`);
      if (updated.length === 0) return "not_found" as const;
      await tx.execute(sql`select app.write_audit('school.status', 'school', ${schoolId}::uuid, ${schoolId}::uuid, null,
        ${JSON.stringify({ status: current.status })}::text::jsonb, ${JSON.stringify({ status })}::text::jsonb, ${reason})`);
      return "ok" as const;
    });
  },
};
