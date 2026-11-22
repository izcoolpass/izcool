"use server";

import { contactDeps, sendContact } from "@/modules/site";
import { requestContext } from "@/shared/infrastructure/http/request-context";
import { formChecked, formText } from "@/shared/kernel/form-data";
import type { FormState } from "@/shared/ui/form-status";

/** Thin adapter: FormData → use case → Result. The caller's address is read from the request, never from the form. */
export async function contactAction(_: FormState, data: FormData): Promise<FormState> {
  return sendContact(
    contactDeps(),
    {
      name: formText(data, "name"),
      school: formText(data, "school"),
      city: formText(data, "city"),
      email: formText(data, "email"),
      whatsapp: formText(data, "whatsapp"),
      message: formText(data, "message"),
      consent: formChecked(data, "consent"),
      website: formText(data, "website"),
    },
    await requestContext(),
  );
}
