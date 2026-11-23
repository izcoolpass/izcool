import { z } from "zod";
import { parseBrPhone } from "@/shared/domain/phone";
import { fieldMeta, IMAGE_KEYS, SITE_KEYS, ALT_MAX, type FieldMeta, type SiteKey } from "../domain/content";

/** Plain text only: no markup characters, no control characters (line breaks only where the field allows them). */
const MARKUP = /[<>]/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function textOf(meta: FieldMeta) {
  const multiline = meta.kind === "title";
  return z
    .string()
    .transform((v) => v.replace(/\r\n?/g, "\n").trim())
    .pipe(
      z
        .string()
        .max(meta.max, `Use até ${meta.max} caracteres.`)
        .refine((v) => !MARKUP.test(v), "Use só texto, sem os sinais < e >.")
        .refine((v) => !CONTROL.test(v), "Há um caractere que não pode ser usado.")
        .refine((v) => multiline || !v.includes("\n"), "Escreva em uma linha só."),
    );
}

/** A section value: "" resets the field to the default; anything else is validated by the field's kind. */
function fieldSchema(key: SiteKey) {
  const meta = fieldMeta(key);
  if (meta.kind === "email") {
    return z
      .string()
      .trim()
      .toLowerCase()
      .max(meta.max, `Use até ${meta.max} caracteres.`)
      .refine((v) => v === "" || z.email().safeParse(v).success, "Informe um e-mail válido.");
  }
  if (meta.kind === "phone") {
    return z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return "";
        const phone = parseBrPhone(v);
        if (!phone) ctx.addIssue({ code: "custom", message: "Informe o WhatsApp com DDD." });
        return phone ?? "";
      });
  }
  return textOf(meta);
}

const FIELD_SCHEMAS = Object.fromEntries(SITE_KEYS.map((key) => [key, fieldSchema(key).optional()])) as unknown as Record<SiteKey, z.ZodOptional<z.ZodType<string>>>;

/** The values of one saved section (only the keys the form carried) and the revision the form was rendered with. */
export const saveContentSchema = z.object({
  revision: z.coerce.number().int().min(0, "Recarregue a página."),
  values: z.object(FIELD_SCHEMAS).strict(),
});
export type SaveContentInput = z.infer<typeof saveContentSchema>;

export const imageKeySchema = z.object({ key: z.enum(IMAGE_KEYS, { error: "Escolha a imagem." }) });

export const altSchema = z
  .string()
  .trim()
  .max(ALT_MAX, `Use até ${ALT_MAX} caracteres.`)
  .refine((v) => !MARKUP.test(v) && !CONTROL.test(v), "Use só texto, sem os sinais < e >.");

export const assetFileSchema = z.object({ file: z.string().max(120) });
