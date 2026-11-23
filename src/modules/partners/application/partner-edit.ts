import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { NOTHING_CHANGED_MESSAGE, partnerEditInput, planPartnerEdit } from "../domain/partner-edit";
import type { PartnerEditDeps, PlatformPartnerActor } from "./edit-ports";

/**
 * D133 — the super admin edits a store's data as support, with a reason of at least 10 characters.
 * Only changed fields are written; one transaction holds the update and its audit row. The logo and
 * the cover stay with the store owner.
 */
export async function adminEditPartner(deps: PartnerEditDeps, actor: PlatformPartnerActor, raw: Record<string, string>): Promise<Result<{ changed: string[] }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = partnerEditInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const { partnerId, reason, ...profile } = parsed.data;

  const outcome = await deps.edits.edit({ partnerId, reason }, (current, categoryNames) => planPartnerEdit(current, { partnerId, reason, ...profile }, categoryNames), actor);
  if (outcome === "not_found") return fail("NOT_FOUND");
  if ("refusal" in outcome) {
    const r = outcome.refusal;
    if (r.reason === "nothing_changed") return fail("PRECONDITION_FAILED", { message: NOTHING_CHANGED_MESSAGE });
    return fail("VALIDATION_FAILED", { fields: r.fields });
  }
  if ("conflict" in outcome) return fail("CONFLICT", { message: "Alguns dados já estão em uso por outra loja.", fields: outcome.conflict });
  return ok({ changed: outcome.changed });
}
