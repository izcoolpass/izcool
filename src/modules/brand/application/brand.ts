import { z } from "zod";
import { sniffImageType } from "@/shared/domain/image";
import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import { BRAND_SIZES, BRAND_SLOTS, ICON_MAX_BYTES, ICON_MIN_SIDE, iconObjectPath, versionOfPrefix } from "../domain/slots";
import type { BrandActor, BrandDeps, BrandIconRow } from "./ports";

const slotInput = z.object({ slot: z.enum(BRAND_SLOTS, { error: "Escolha o endereço do ícone." }) });
const fileInput = z.object({ slot: z.enum(BRAND_SLOTS), size: z.enum(BRAND_SIZES), v: z.string().max(64).nullish() });

const fileError = (message: string) => fail("VALIDATION_FAILED", { message, fields: { icon: [message] } });

/** What the admin screen shows: every slot with its current upload id (null = the shipped default). */
export async function listBrandIcons(deps: BrandDeps, actor: BrandActor): Promise<Result<BrandIconRow[]>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  return ok(await deps.store.list());
}

/**
 * Super admin: one square image becomes the five PNG sizes of a slot. Bytes are sniffed (never the declared type),
 * decoded and re-encoded by the server; the row, the audit entry and the files go together, and the previous files
 * are deleted after the commit.
 */
export async function uploadBrandIcon(deps: BrandDeps, actor: BrandActor, rawSlot: unknown, bytes: Uint8Array): Promise<Result<{ version: string }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = slotInput.safeParse({ slot: rawSlot });
  if (!parsed.success) return failFromZod(parsed.error);
  if (bytes.length === 0) return fileError("Escolha o arquivo do ícone.");
  if (bytes.length > ICON_MAX_BYTES) return fileError("Arquivo grande demais. O limite é 2 MB.");
  if (!sniffImageType(bytes)) return fileError("Formato não aceito. Envie o ícone em PNG, JPG ou WebP.");
  const image = await deps.images.icons(bytes);
  if (image === "unreadable") return fileError("Não conseguimos abrir este arquivo. Exporte o ícone de novo em PNG.");
  if (image === "not_square") return fileError("O ícone precisa ser quadrado, com a mesma largura e altura.");
  if (image === "too_small") return fileError(`Ícone pequeno demais. Use uma imagem com pelo menos ${ICON_MIN_SIDE} × ${ICON_MIN_SIDE} pixels.`);

  const prefix = `brand/${parsed.data.slot}/${deps.newId()}`;
  let outcome;
  try {
    outcome = await deps.store.set(actor, parsed.data.slot, prefix, () => deps.files.put(prefix, image.icons));
  } catch (error) {
    await deps.files.removePrefix(prefix).catch(() => undefined);
    throw error;
  }
  if (outcome.kind === "forbidden") {
    await deps.files.removePrefix(prefix).catch(() => undefined);
    return fail("FORBIDDEN");
  }
  if (outcome.previous) await deps.files.removePrefix(outcome.previous).catch(() => undefined);
  return ok({ version: versionOfPrefix(prefix) });
}

/** Back to the icons that ship with the app. Audited; the files are deleted after the commit. */
export async function resetBrandIcon(deps: BrandDeps, actor: BrandActor, rawSlot: unknown): Promise<Result<null>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = slotInput.safeParse({ slot: rawSlot });
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.clear(actor, parsed.data.slot);
  if (outcome.kind === "forbidden") return fail("FORBIDDEN");
  if (outcome.kind === "not_found") return fail("NOT_FOUND");
  await deps.files.removePrefix(outcome.previous).catch(() => undefined);
  return ok(null);
}

export type BrandIconFile = { kind: "file"; bytes: Uint8Array; current: boolean } | { kind: "default" };

/**
 * Public (the icon is the product's face): the bytes of `slot`/`size`, or "default" when the slot has no upload or the
 * file is missing. `current` tells whether the requested version is the live one (then the URL is immutable).
 */
export async function brandIconFile(deps: Pick<BrandDeps, "files">, rows: readonly BrandIconRow[], raw: { slot: string; size: string; v?: string | null }): Promise<Result<BrandIconFile>> {
  const parsed = fileInput.safeParse(raw);
  if (!parsed.success) return fail("NOT_FOUND");
  const row = rows.find((r) => r.slot === parsed.data.slot);
  if (!row) return ok({ kind: "default" });
  const bytes = await deps.files.read(iconObjectPath(row.filePrefix, parsed.data.size));
  if (!bytes) return ok({ kind: "default" });
  return ok({ kind: "file", bytes, current: parsed.data.v === versionOfPrefix(row.filePrefix) });
}

