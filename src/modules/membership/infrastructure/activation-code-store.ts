import "server-only";
import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { digest } from "@/shared/infrastructure/crypto/pii";
import { executorOf, type SqlExecutor } from "@/shared/infrastructure/db/executor";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import { serverEnv } from "@/shared/infrastructure/env";
import type { ActivationCodeCrypto, ActivationCodeStore, IssuedCard } from "../application/ports";
import type { IssueCodesInput } from "../domain/activation-codes";
import { generateActivationCode } from "../domain/activation-codes";
import { pgErrorOf } from "./member-sql";

/** Same HMAC domain the activation flow (US2.3) matches against. */
export const activationCodeCrypto: ActivationCodeCrypto = {
  generate: () => generateActivationCode((n) => randomInt(n)),
  digest: (code) => digest(code, serverEnv().PII_HMAC_KEY, "activation_code"),
};

type IssuedRecord = { ord: number; member_id: string; full_name: string; member_code: string; detail: string | null };

/** `app.issue_activation_codes` checks the school, picks the cards, stores the digests and audits. */
export async function issueActivationCodesSql(tx: SqlExecutor, schoolId: string, input: Omit<IssueCodesInput, "quantity">, digests: readonly string[]): Promise<IssuedCard[]> {
  const rows = await tx.execute<IssuedRecord>(sql`
    select ord, member_id, full_name, member_code, detail
      from app.issue_activation_codes(${schoolId}::uuid, ${input.kind}::app.member_kind, ${input.classGroup}, ${input.replace},
        (select array_agg(d order by i) from jsonb_array_elements_text(${JSON.stringify(digests)}::text::jsonb) with ordinality as t(d, i)))`);
  return rows.map((r) => ({ ord: Number(r.ord), memberId: r.member_id, fullName: r.full_name, memberCode: r.member_code, detail: r.detail }));
}

export const activationCodeStore: ActivationCodeStore = {
  async issue(schoolId, input, digests, actor) {
    try {
      return await withUserTransaction({ accountId: actor.accountId, requestIp: actor.requestIp ?? undefined }, (tx) =>
        issueActivationCodesSql(executorOf(tx), schoolId, input, digests),
      );
    } catch (error) {
      const e = pgErrorOf(error);
      if (e.code === "23505" && e.constraint_name === "activation_codes_code_digest_key") return "collision";
      throw error;
    }
  },
};
