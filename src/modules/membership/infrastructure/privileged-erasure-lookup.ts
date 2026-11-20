import "server-only";
import { sql } from "drizzle-orm";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";

/**
 * "Returning member" notice (US3.1). `member_erasures` is readable by the super admin only, so
 * school staff get just the erasure date, and only for a CPF digest of a card they can already see
 * in their own school — the caller passes both from an RLS-scoped read.
 */
export async function erasedAtInSchool(schoolId: string, cpfDigest: string): Promise<string | null> {
  const [row] = await withSystemTransaction({ actorAccountId: null, purpose: "member: returning notice" }, (tx) =>
    tx.execute<{ erased_at: string }>(sql`
      select erased_at::text as erased_at from app.member_erasures where school_id = ${schoolId} and cpf_digest = ${cpfDigest}`),
  );
  return row?.erased_at ?? null;
}
