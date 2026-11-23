"use server";

import { revalidatePath } from "next/cache";
import { requireActor, type FormState } from "@/modules/identity";
import { adminEditPartner, partnerEditDeps } from "@/modules/partners";
import { tenancyActor } from "@/modules/tenancy";
import { formTexts } from "@/shared/kernel/form-data";

const PARTNER_EDIT_FIELDS = ["partnerId", "tradeName", "legalName", "cnpj", "categoryId", "description", "phone", "whatsapp", "instagram", "website", "avgTicket", "reason"] as const;

/** D133 - the super admin edits a store as support; the reason is mandatory and audited with the changed fields. */
export async function adminEditPartnerAction(_: FormState, data: FormData): Promise<FormState> {
  const actor = tenancyActor(await requireActor("admin"));
  const result = await adminEditPartner(partnerEditDeps(), actor, formTexts(data, PARTNER_EDIT_FIELDS));
  if (result.success) revalidatePath("/admin/parceiros", "layout");
  return result;
}
