"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireActor, type FormState } from "@/modules/identity";
import { isSiteKey, removeSiteImage, saveSiteContent, siteActor, siteDeps, SITE_SETTINGS_TAG, uploadSiteImage } from "@/modules/site";
import { formText } from "@/shared/kernel/form-data";
import { fail, type Result } from "@/shared/kernel/result";

/**
 * Super admin actions of the site editor (D130). Each one re-derives the actor from the session, hands the raw form to
 * its use case (which checks super admin and validates) and refreshes the admin page and the marketing pages.
 */
async function run<T>(handler: (actor: ReturnType<typeof siteActor>) => Promise<Result<T>>): Promise<FormState> {
  const result = await handler(siteActor(await requireActor("admin")));
  if (result.success) {
    updateTag(SITE_SETTINGS_TAG);
    revalidatePath("/admin/site");
    revalidatePath("/site", "layout");
  }
  return result;
}

/** One section form: every field it carries is a site key (`home.title`, `footer.tagline`...), plus the revision it was rendered with. */
export async function saveSectionAction(_: FormState, data: FormData): Promise<FormState> {
  const values: Record<string, string> = {};
  for (const name of new Set(data.keys())) if (isSiteKey(name)) values[name] = formText(data, name);
  return run((actor) => saveSiteContent(siteDeps(), actor, { revision: formText(data, "revision"), values }));
}

export async function uploadImageAction(_: FormState, data: FormData): Promise<FormState> {
  const file = data.get("image");
  if (!(file instanceof File) || file.size === 0) return fail("VALIDATION_FAILED", { message: "Escolha o arquivo da imagem.", fields: { image: ["Escolha o arquivo da imagem."] } });
  const bytes = new Uint8Array(await file.arrayBuffer());
  return run((actor) => uploadSiteImage(siteDeps(), actor, { key: formText(data, "key"), alt: formText(data, "alt") }, bytes));
}

export async function removeImageAction(_: FormState, data: FormData): Promise<FormState> {
  return run((actor) => removeSiteImage(siteDeps(), actor, formText(data, "key")));
}
