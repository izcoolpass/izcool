import { sniffImageType } from "@/shared/domain/image";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { DEFAULT_COPY, IMAGE_FILE, SITE_IMAGE_MAX_BYTES, imageFileName, isSiteKey, type ImageKey, type SiteImage, type SiteKey } from "../domain/content";
import type { ContentPatch, SiteActor, SiteDeps, SiteRow } from "./site-ports";
import { altSchema, assetFileSchema, imageKeySchema, saveContentSchema } from "./site-schemas";

export const STALE_MESSAGE = "Outra pessoa salvou antes de você. Recarregue a página.";

const fileError = (message: string) => fail("VALIDATION_FAILED", { message, fields: { image: [message] } });

/** What the admin screen edits: the stored overrides, the images and the revision the next save must carry. Super admin only. */
export async function readSiteForAdmin(deps: SiteDeps, actor: SiteActor): Promise<Result<SiteRow>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  return ok(await deps.store.read());
}

/**
 * Super admin: saves the text of one section. Blank means "back to the default"; a value equal to the default is
 * stored as blank, so the code's default keeps applying. The store compares the revision under a row lock.
 */
export async function saveSiteContent(deps: SiteDeps, actor: SiteActor, raw: unknown): Promise<Result<{ revision: number; changed: number }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = saveContentSchema.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const patch: ContentPatch = {};
  for (const [key, value] of Object.entries(parsed.data.values)) {
    if (!isSiteKey(key) || value === undefined) continue;
    patch[key as SiteKey] = value === "" || value === DEFAULT_COPY[key] ? null : value;
  }
  const outcome = await deps.store.saveContent(actor, parsed.data.revision, patch);
  if (outcome.kind === "forbidden") return fail("FORBIDDEN");
  if (outcome.kind === "stale") return fail("CONFLICT", { message: STALE_MESSAGE });
  return ok({ revision: outcome.revision, changed: outcome.changed });
}

/**
 * Super admin: one image of the site. The bytes are sniffed (never the declared type), decoded and re-encoded by the
 * server (hero: WebP up to 1600 px wide; share image: 1200 × 630 JPEG), metadata dropped, a new file name every time.
 * The row, the audit entry and the file go together; the previous file is deleted after the commit.
 */
export async function uploadSiteImage(deps: SiteDeps, actor: SiteActor, raw: { key: string; alt: string }, bytes: Uint8Array): Promise<Result<{ file: string }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const key = imageKeySchema.safeParse({ key: raw.key });
  if (!key.success) return failFromZod(key.error);
  const isShare = key.data.key === "og";
  const alt = altSchema.safeParse(raw.alt);
  if (!alt.success) return fail("VALIDATION_FAILED", { fields: { alt: alt.error.issues.map((i) => i.message) } });
  if (!isShare && alt.data === "") return fail("VALIDATION_FAILED", { message: "Descreva a imagem para quem não consegue vê-la.", fields: { alt: ["Descreva a imagem para quem não consegue vê-la."] } });
  if (bytes.length === 0) return fileError("Escolha o arquivo da imagem.");
  if (bytes.length > SITE_IMAGE_MAX_BYTES) return fileError("Arquivo grande demais. O limite é 4 MB.");
  if (!sniffImageType(bytes)) return fileError("Formato não aceito. Envie a imagem em PNG, JPG ou WebP.");

  const processed = isShare ? await deps.images.share(bytes) : await deps.images.hero(bytes);
  if (processed === "unreadable") return fileError("Não conseguimos abrir este arquivo. Exporte a imagem de novo em PNG ou JPG.");
  if (processed === "too_small") return fileError(isShare ? "Imagem pequena demais. Use pelo menos 1200 × 630 pixels." : "Imagem pequena demais. Use pelo menos 800 pixels de largura.");
  const output = "jpeg" in processed ? { bytes: processed.jpeg, type: "image/jpeg" } : { bytes: processed.webp, type: "image/webp" };

  const file = imageFileName(key.data.key, deps.newId());
  const image: SiteImage = { file, alt: isShare ? null : alt.data };
  const put = () => deps.files.put(file, output.bytes, output.type);
  let outcome;
  try {
    outcome = await deps.store.setImage(actor, key.data.key, image, put);
  } catch (error) {
    await deps.files.remove(file).catch(() => undefined);
    throw error;
  }
  if (outcome.kind === "forbidden") return fail("FORBIDDEN");
  if (outcome.previous) await deps.files.remove(outcome.previous.file).catch(() => undefined);
  return ok({ file });
}

/** Back to the illustration the page ships with. Audited; the file is deleted after the commit. */
export async function removeSiteImage(deps: SiteDeps, actor: SiteActor, rawKey: string): Promise<Result<null>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const key = imageKeySchema.safeParse({ key: rawKey });
  if (!key.success) return failFromZod(key.error);
  const outcome = await deps.store.setImage(actor, key.data.key as ImageKey, null, async () => undefined);
  if (outcome.kind === "forbidden") return fail("FORBIDDEN");
  if (outcome.previous) await deps.files.remove(outcome.previous.file).catch(() => undefined);
  return ok(null);
}

/** The bytes behind `/api/site-assets/<file>` (public marketing content). Only names the server itself writes. */
export async function siteAssetFile(deps: Pick<SiteDeps, "files">, raw: { file: string }): Promise<Result<{ bytes: Uint8Array; contentType: string }>> {
  const parsed = assetFileSchema.safeParse(raw);
  if (!parsed.success || !IMAGE_FILE.test(parsed.data.file)) return fail("NOT_FOUND");
  const bytes = await deps.files.read(parsed.data.file);
  return bytes ? ok({ bytes, contentType: parsed.data.file.endsWith(".jpg") ? "image/jpeg" : "image/webp" }) : fail("NOT_FOUND");
}

