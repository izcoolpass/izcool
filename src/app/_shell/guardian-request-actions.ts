"use server";

import { revalidatePath } from "next/cache";
import { requireActor, type FormState } from "@/modules/identity";
import { cancelGuardianRequest, claimActor, claimGuardian, guardianRequestDeps } from "@/modules/guardianship";
import { AREAS } from "@/shared/domain/access";
import { formText } from "@/shared/kernel/form-data";

/** D136 — "Sou responsável por um aluno" on Minha conta. The requester is the session, never a field of the form. */
export async function claimGuardianAction(_: FormState, data: FormData): Promise<FormState> {
  const actor = claimActor(await requireActor(AREAS));
  const result = await claimGuardian(guardianRequestDeps(), actor, { code: formText(data, "code"), birthDate: formText(data, "birthDate"), relationship: formText(data, "relationship") });
  if (result.success) revalidatePath("/", "layout");
  return result;
}

/** The requester withdraws a request still waiting. */
export async function cancelGuardianRequestAction(_: FormState, data: FormData): Promise<FormState> {
  const actor = claimActor(await requireActor(AREAS));
  const result = await cancelGuardianRequest(guardianRequestDeps(), actor, { requestId: formText(data, "requestId") });
  if (result.success) revalidatePath("/", "layout");
  return result;
}
