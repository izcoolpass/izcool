import "server-only";
import { sql } from "drizzle-orm";
import { withUserTransaction, type SessionIdentity } from "@/shared/infrastructure/db/session";
import type { GuardianRow } from "../application/ports";
import { maskEmail, type GuardianRelationship } from "../domain/guardianship";

/**
 * The school list on the student page, as the staff session: `app.member_guardians` only answers for
 * schools the caller manages. E-mails are masked here, before any page sees them.
 */
export async function memberGuardians(viewer: SessionIdentity, memberId: string): Promise<GuardianRow[]> {
  const rows = await withUserTransaction(viewer, (tx) =>
    tx.execute<{ id: string; guardian_name: string; email: string; relationship: GuardianRelationship; status: "invited" | "active" }>(
      sql`select id, guardian_name, email, relationship, status from app.member_guardians(${memberId}::uuid)`,
    ),
  );
  return rows.map((r) => ({ id: r.id, guardianName: r.guardian_name, maskedEmail: maskEmail(r.email), relationship: r.relationship, status: r.status }));
}
