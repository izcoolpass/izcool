import { z } from "zod";
import { RATE_LIMITS, type RateLimiter, type SecurityEventSink } from "@/modules/security";
import { parseBrPhone } from "@/shared/domain/phone";
import { singleLineText } from "@/shared/domain/text";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";

/** What the account page shows and lets the person change: their display name and phone. The e-mail is shown, never edited. */
export interface AccountProfile {
  fullName: string;
  email: string;
  /** E.164, or null. */
  phone: string | null;
  /** D115: when the login e-mail was last changed, or null. */
  emailChangedAt: Date | null;
}

/** Reads and writes as the person's own session: the caller is the account, never an id from the form. */
export interface AccountProfileStore {
  read(accountId: string): Promise<AccountProfile | null>;
  update(accountId: string, input: { fullName: string; phone: string | null }): Promise<"ok" | "not_found">;
}

export interface AccountProfileDeps {
  store: AccountProfileStore;
  limiter: RateLimiter;
  events: SecurityEventSink;
}

export interface AccountProfileActor {
  accountId: string;
  requestIp: string | null;
}

export const PHONE_HELP = "Informe o telefone com DDD, como (62) 99999-9999.";

const profileInput = z.object({
  fullName: z.string().transform(singleLineText).pipe(z.string().min(2, "Informe seu nome, de 2 a 120 letras.").max(120, "Informe seu nome, de 2 a 120 letras.")),
  phone: z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (value === "") return null;
      const phone = parseBrPhone(value);
      if (phone === null) ctx.addIssue({ code: "custom", message: PHONE_HELP });
      return phone ?? z.NEVER;
    }),
});

/** The account page's data, or null when the account row is gone. */
export function readAccountProfile(deps: AccountProfileDeps, accountId: string): Promise<AccountProfile | null> {
  return deps.store.read(accountId);
}

/** Changes the caller's own name and phone. 20 saves per 15 minutes per account. */
export async function updateAccountProfile(deps: AccountProfileDeps, actor: AccountProfileActor, raw: { fullName: string; phone: string }): Promise<Result<{ saved: true }>> {
  const parsed = profileInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const verdict = await deps.limiter.hit([{ rule: RATE_LIMITS.accountProfileAccount, key: actor.accountId }]);
  if (!verdict.allowed) {
    await deps.events.record({ kind: "rate_limit.account_profile", severity: "warning", statusCode: 429, actorAccountId: actor.accountId, ip: actor.requestIp });
    return fail("RATE_LIMITED", { retryAfterSeconds: verdict.retryAfterSeconds });
  }
  const outcome = await deps.store.update(actor.accountId, parsed.data);
  return outcome === "ok" ? ok({ saved: true }) : fail("NOT_FOUND");
}
