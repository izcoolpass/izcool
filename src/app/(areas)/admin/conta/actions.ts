"use server";

import { revalidatePath } from "next/cache";
import { requireActor, type FormState } from "@/modules/identity";
import { mfaDeps, regenerateRecoveryCodes } from "@/modules/mfa";
import { requestContext } from "@/shared/infrastructure/http/request-context";
import { formText } from "@/shared/kernel/form-data";

/** D120 — new recovery codes for the signed-in super admin; the gate here is the full one (aal2 where required). */
export async function regenerateRecoveryCodesAction(_: FormState, data: FormData): Promise<FormState> {
  const actor = await requireActor("admin");
  const result = await regenerateRecoveryCodes(mfaDeps(), { accountId: actor.accountId }, { code: formText(data, "code") }, await requestContext());
  if (result.success) revalidatePath("/admin/conta");
  return result;
}
