import { RATE_LIMITS } from "@/modules/security";
import { formatActivationCode } from "@/shared/domain/activation-code";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { CODE_VALID_DAYS, issueCodesInput } from "../domain/activation-codes";
import type { IssuedCard, MembershipActor, MembershipDeps } from "./ports";
import { throttle } from "./throttle";

const CODE_RULES = { account: RATE_LIMITS.codeIssueAccount, school: RATE_LIMITS.codeIssueSchool };
const ATTEMPTS = 3;

export interface IssuedCode extends Omit<IssuedCard, "ord"> {
  /** Plaintext, formatted XXXX-XXXX. Exists only in this response: the DB keeps the digest. */
  code: string;
}

export interface CodeBatch {
  codes: IssuedCode[];
  validDays: number;
}

function freshCodes(deps: Pick<MembershipDeps, "codeCrypto">, quantity: number): string[] {
  const codes = new Set<string>();
  while (codes.size < quantity) codes.add(deps.codeCrypto.generate());
  return [...codes];
}

/**
 * US3.5 — printable one-time codes for active cards that have no account yet, up to 500 per batch.
 * Cards already holding a valid code are skipped unless `replace` is on. The plaintext is returned
 * once and never stored (D87).
 */
export async function issueActivationCodes(deps: MembershipDeps, actor: MembershipActor, raw: Record<string, string>): Promise<Result<CodeBatch>> {
  const schoolId = actor.schoolId;
  if (!schoolId) return fail("FORBIDDEN");
  const limited = await throttle(deps, { ...actor, schoolId }, CODE_RULES, "code_issue");
  if (limited) return limited;
  const parsed = issueCodesInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const { quantity, ...input } = parsed.data;

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const plain = freshCodes(deps, quantity);
    const issued = await deps.codes.issue(schoolId, input, plain.map((c) => deps.codeCrypto.digest(c)), actor);
    if (issued === "collision") continue;
    const codes = issued.map(({ ord, ...card }) => ({ ...card, code: formatActivationCode(plain[ord - 1] ?? "") }));
    return ok({ codes, validDays: CODE_VALID_DAYS });
  }
  return fail("UNAVAILABLE");
}
