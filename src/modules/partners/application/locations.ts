import { z } from "zod";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { hoursFromForm, locationInput, type LocationInput } from "../domain/location";
import { ownerOf } from "./guards";
import type { PartnerActor, PartnersDeps } from "./ports";

const locationId = z.uuid();

/** Validated location form; the `hours_*` pairs become the opening-hours document. */
function parseLocation(raw: Record<string, string>): Result<LocationInput> {
  const { hours, errors } = hoursFromForm(raw);
  const parsed = locationInput.safeParse({ ...raw, isPrimary: raw.isPrimary === "on" });
  if (!parsed.success) {
    const base = failFromZod(parsed.error);
    return !base.success && Object.keys(errors).length > 0 ? fail("VALIDATION_FAILED", { fields: { ...base.error.fields, ...errors } }) : base;
  }
  if (Object.keys(errors).length > 0) return fail("VALIDATION_FAILED", { fields: errors });
  return ok({ ...parsed.data, hours });
}

/** US6.4 — create (no `locationId`) or edit one address. The first becomes primary; promoting one demotes the rest (DB trigger). */
export async function saveLocation(deps: PartnersDeps, actor: PartnerActor, raw: Record<string, string>): Promise<Result<{ locationId: string }>> {
  const who = await ownerOf(deps, actor);
  if (!who.success) return who;
  const input = parseLocation(raw);
  if (!input.success) return input;
  if (!raw.locationId) return ok({ locationId: (await deps.locations.create(who.data, input.data)).id });
  const id = locationId.safeParse(raw.locationId);
  if (!id.success) return fail("NOT_FOUND");
  const outcome = await deps.locations.update(who.data, id.data, input.data);
  return outcome === "ok" ? ok({ locationId: id.data }) : fail("NOT_FOUND");
}

export async function removeLocation(deps: PartnersDeps, actor: PartnerActor, raw: { locationId: string }): Promise<Result<{ removed: true }>> {
  const who = await ownerOf(deps, actor);
  if (!who.success) return who;
  const id = locationId.safeParse(raw.locationId);
  if (!id.success) return fail("NOT_FOUND");
  const outcome = await deps.locations.remove(who.data, id.data);
  if (outcome === "not_found") return fail("NOT_FOUND");
  if (outcome === "primary") return fail("PRECONDITION_FAILED", { message: "Este é o endereço principal. Escolha outro como principal antes de remover este." });
  return ok({ removed: true });
}
