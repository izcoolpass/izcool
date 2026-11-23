import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { validatePublish } from "../domain/publish";
import type { PrivacyActor, PrivacyDeps, RequestContext } from "./ports";
import { acceptSchema, cancelScheduledSchema, publishSchema, saveDraftSchema } from "./schemas";

export async function saveDraft(deps: PrivacyDeps, actor: PrivacyActor, raw: unknown): Promise<Result<null>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = saveDraftSchema.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.saveDraft(actor, parsed.data);
  return outcome === "saved" ? ok(null) : fail("FORBIDDEN");
}

export async function discardDraft(deps: PrivacyDeps, actor: PrivacyActor, raw: unknown): Promise<Result<null>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = saveDraftSchema.pick({ docType: true }).safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.discardDraft(actor, parsed.data.docType);
  return outcome === "discarded" ? ok(null) : fail("FORBIDDEN");
}

/**
 * Publishes a version (super admin): validates, then one transaction inserts it, drops the draft and
 * writes the audit row. One pending schedule per document: cancel it first.
 */
export async function publishDocument(deps: PrivacyDeps, actor: PrivacyActor, raw: unknown): Promise<Result<{ version: string; effectiveAt: string }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = publishSchema.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const check = validatePublish(parsed.data, deps.now());
  if (!check.ok) return fail("VALIDATION_FAILED", { fields: check.fields });
  const { title, body, effectiveOn } = check.value;
  const outcome = await deps.store.publish(actor, { docType: parsed.data.docType, title, body, effectiveOn, requiresReacceptance: parsed.data.requiresReacceptance });
  if (outcome.kind === "forbidden") return fail("FORBIDDEN");
  if (outcome.kind === "scheduled_exists") {
    return fail("CONFLICT", { message: `Já existe uma versão agendada (${outcome.version}). Cancele o agendamento antes de publicar outra.` });
  }
  return ok({ version: outcome.version, effectiveAt: outcome.effectiveAt });
}

/** Cancels a version that has not taken effect yet and has no acceptance (super admin). */
export async function cancelScheduled(deps: PrivacyDeps, actor: PrivacyActor, raw: unknown): Promise<Result<null>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = cancelScheduledSchema.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.cancelScheduled(actor, parsed.data.docType, parsed.data.version);
  if (outcome === "cancelled") return ok(null);
  if (outcome === "forbidden") return fail("FORBIDDEN");
  if (outcome === "not_found") return fail("NOT_FOUND");
  return fail("PRECONDITION_FAILED", {
    message: outcome === "has_consents" ? "Esta versão já tem aceites e não pode ser cancelada." : "Só dá para cancelar uma versão que ainda não entrou em vigor.",
  });
}

/**
 * The signed-in person accepts what is pending for THEM (gate, D126). `accountId` is the session's,
 * never input; a version that is not in force or not pending for this account is refused.
 */
export async function acceptDocuments(deps: PrivacyDeps, accountId: string, raw: unknown, request: RequestContext): Promise<Result<{ count: number }>> {
  const parsed = acceptSchema.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.accept(accountId, parsed.data, request);
  if (outcome.kind === "accepted") return ok({ count: outcome.count });
  if (outcome.kind === "no_account") return fail("NOT_FOUND");
  return fail("PRECONDITION_FAILED", { message: "Estes documentos mudaram. Atualize a página e leia de novo." });
}
