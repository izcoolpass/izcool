import { z } from "zod";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import type { Profile } from "../domain/profiles";
import type { IdentityDeps } from "./deps";

const suspendInput = z.object({
  accountId: z.uuid(),
  reason: z.string().trim().min(3, "Explique o motivo (mínimo 3 caracteres).").max(280),
});

/**
 * US2.7 — suspension is immediate everywhere: the account row flips, every Auth session is deleted
 * in the same transaction (refresh tokens die; the guard sees `session_live = false` on the next
 * request) and RLS helpers deny non-active accounts (V09). Super admin only.
 */
export async function suspendAccount(
  deps: Pick<IdentityDeps, "store" | "events">,
  actor: { accountId: string; profile: Profile; requestIp: string | null },
  raw: z.input<typeof suspendInput>,
): Promise<Result<{ suspended: true }>> {
  if (actor.profile.kind !== "role" || actor.profile.role !== "super_admin") return fail("FORBIDDEN");
  const parsed = suspendInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  if (parsed.data.accountId === actor.accountId) return fail("PRECONDITION_FAILED", { message: "Você não pode suspender a própria conta." });
  await deps.store.suspendAccount({ accountId: parsed.data.accountId, actorAccountId: actor.accountId, reason: parsed.data.reason });
  await deps.events.record({ kind: "account.suspended", severity: "warning", actorAccountId: actor.accountId, ip: actor.requestIp, metadata: { conta: parsed.data.accountId } });
  return ok({ suspended: true });
}
