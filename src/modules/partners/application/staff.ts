import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { createStaffInput, resetPinInput, staffStatusInput, updateStaffInput } from "../domain/staff";
import { ownerOf } from "./guards";
import type { Conflict, PartnerActor, PartnersDeps } from "./ports";

const LOCATION_GONE = () => fail("VALIDATION_FAILED", { fields: { locationId: ["Escolha um endereço da lista."] } });
const isConflict = (outcome: unknown): outcome is Conflict => typeof outcome === "object" && outcome !== null && "conflict" in outcome;
const taken = (c: Conflict) => fail("CONFLICT", { message: "Confira os campos destacados.", fields: c.conflict });

/** US6.5 — an attendant with a 4-digit PIN. The PIN is stored as HMAC(store ‖ PIN) and never shown again (V11). */
export async function createStaff(deps: PartnersDeps, actor: PartnerActor, raw: Record<string, string>): Promise<Result<{ staffId: string }>> {
  const who = await ownerOf(deps, actor);
  if (!who.success) return who;
  const parsed = createStaffInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.staff.create(who.data, { ...parsed.data, pinDigest: deps.pinDigest(who.data.partnerId, parsed.data.pin) });
  if (outcome === "location_not_found") return LOCATION_GONE();
  if (isConflict(outcome)) return taken(outcome);
  return ok({ staffId: outcome.id });
}

export async function updateStaff(deps: PartnersDeps, actor: PartnerActor, raw: Record<string, string>): Promise<Result<{ saved: true }>> {
  const who = await ownerOf(deps, actor);
  if (!who.success) return who;
  const parsed = updateStaffInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.staff.update(who.data, parsed.data.staffId, { displayName: parsed.data.displayName, locationId: parsed.data.locationId });
  if (outcome === "not_found") return fail("NOT_FOUND");
  if (outcome === "location_not_found") return LOCATION_GONE();
  return isConflict(outcome) ? taken(outcome) : ok({ saved: true });
}

export async function resetStaffPin(deps: PartnersDeps, actor: PartnerActor, raw: Record<string, string>): Promise<Result<{ saved: true }>> {
  const who = await ownerOf(deps, actor);
  if (!who.success) return who;
  const parsed = resetPinInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.staff.setPin(who.data, parsed.data.staffId, deps.pinDigest(who.data.partnerId, parsed.data.pin));
  if (outcome === "not_found") return fail("NOT_FOUND");
  return isConflict(outcome) ? taken(outcome) : ok({ saved: true });
}

/** Suspended, never deleted: the history of validations keeps the name. */
export async function setStaffStatus(deps: PartnersDeps, actor: PartnerActor, raw: Record<string, string>): Promise<Result<{ saved: true }>> {
  const who = await ownerOf(deps, actor);
  if (!who.success) return who;
  const parsed = staffStatusInput.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.staff.setStatus(who.data, parsed.data.staffId, parsed.data.status);
  if (outcome === "not_found") return fail("NOT_FOUND");
  if (isConflict(outcome)) {
    return fail("CONFLICT", { message: "Outro atendente ativo já usa o PIN desta pessoa. Defina um PIN novo e reative.", fields: outcome.conflict });
  }
  return ok({ saved: true });
}
