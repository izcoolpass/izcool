"use server";

import { revalidatePath } from "next/cache";
import { requireActor, type FormState } from "@/modules/identity";
import { adminEditMember, memberEditDeps, platformActor } from "@/modules/membership";
import { formText, formTexts } from "@/shared/kernel/form-data";

const EDIT_FIELDS = ["memberId", "kind", "fullName", "cpf", "birthDate", "email", "phone", "enrollmentCode", "course", "classGroup", "validUntil", "jobTitle", "department", "reason"] as const;

/** D128 — the super admin edits any member of the school in the route; the reason is mandatory and audited. */
export async function adminEditMemberAction(_: FormState, data: FormData): Promise<FormState> {
  const actor = platformActor(await requireActor("admin"));
  const schoolId = formText(data, "schoolId");
  const result = await adminEditMember(memberEditDeps(), actor, schoolId, formTexts(data, EDIT_FIELDS));
  if (result.success) revalidatePath(`/admin/escolas/${schoolId}`, "layout");
  return result;
}
