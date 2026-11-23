import "server-only";
import { sql } from "drizzle-orm";
import { likePattern } from "@/shared/infrastructure/db/like";
import { withUserTransaction, type SessionIdentity } from "@/shared/infrastructure/db/session";
import type { AdminMemberPage } from "../application/read-models";
import type { ListMembersQuery, MemberStatus, RegistrableKind } from "../domain/member";
import { maskedCpfOf } from "./cpf-crypto";

export const ADMIN_MEMBERS_PAGE_SIZE = 25;

/**
 * D128 — the members of ONE school as the platform admin sees them: name, card code and masked CPF.
 * Filtered by name or card code and paginated in SQL (the window count rides on the page rows).
 * Dependents are not listed: they are not registered by the school.
 */
export async function adminSchoolMembers(viewer: SessionIdentity, schoolId: string, query: ListMembersQuery): Promise<AdminMemberPage> {
  const pattern = likePattern(query.q);
  const rows = await withUserTransaction(viewer, (tx) =>
    tx.execute<{ id: string; full_name: string; member_code: string; kind: RegistrableKind; status: MemberStatus; cpf_ciphertext: string; activated: boolean; total: number }>(sql`
      select m.id, m.full_name, m.member_code, m.kind, m.status, m.cpf_ciphertext, m.account_id is not null as activated,
             count(*) over ()::int as total
        from app.members m
       where m.school_id = ${schoolId} and m.kind in ('student', 'employee')
         and (${query.q} = '' or m.full_name ilike ${pattern} or m.member_code ilike ${pattern})
         and (${query.status} = '' or m.status::text = ${query.status})
       order by m.full_name, m.id
       limit ${ADMIN_MEMBERS_PAGE_SIZE} offset ${(query.page - 1) * ADMIN_MEMBERS_PAGE_SIZE}`),
  );
  return {
    total: Number(rows[0]?.total ?? 0),
    rows: rows.map((r) => ({
      id: r.id, fullName: r.full_name, memberCode: r.member_code, kind: r.kind, status: r.status, cpfMasked: maskedCpfOf(r.cpf_ciphertext), activated: r.activated,
    })),
  };
}
