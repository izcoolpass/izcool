import "server-only";
import { sql } from "drizzle-orm";
import { withUserTransaction, type SessionIdentity } from "@/shared/infrastructure/db/session";
import type { PendingGuardianRequest } from "../application/guardian-request-ports";
import type { GuardianRelationship } from "../domain/guardianship";

/**
 * The school queue of "Sou responsável por…" requests, oldest first, as the staff session: RLS
 * (`guardian_requests_read`) keeps it to managed schools and the explicit `school_id` filter is the
 * ownership check on top. The requester's e-mail was masked when the request was made.
 */
export async function pendingGuardianRequests(viewer: SessionIdentity, schoolId: string): Promise<PendingGuardianRequest[]> {
  const rows = await withUserTransaction(viewer, (tx) =>
    tx.execute<{
      id: string; full_name: string; member_code: string; requester_name: string; requester_email_masked: string; relationship: GuardianRelationship; created_at: string; own: boolean;
    }>(sql`
      select r.id, m.full_name, m.member_code, r.requester_name, r.requester_email_masked, r.relationship, r.created_at::text as created_at,
             (r.requester_account_id = (select auth.uid()) or r.member_id in (select app.my_household_member_ids())) as own
        from app.guardian_requests r
        join app.members m on m.id = r.member_id and m.school_id = r.school_id
       where r.school_id = ${schoolId} and r.status = 'pending'
       order by r.created_at, r.id`),
  );
  return rows.map((r) => ({
    id: r.id, studentName: r.full_name, memberCode: r.member_code, requesterName: r.requester_name, maskedEmail: r.requester_email_masked,
    relationship: r.relationship, createdAt: r.created_at, ownHousehold: r.own,
  }));
}
