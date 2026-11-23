import { z } from "zod";
import { DOC_TYPES } from "../domain/documents";
import { BODY_MAX, TITLE_MAX } from "../domain/publish";

export const docTypeSchema = z.enum(DOC_TYPES);
const versionSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}(\.\d+)?$/, "Versão inválida.").max(20);

export const saveDraftSchema = z.object({
  docType: docTypeSchema,
  title: z.string().max(TITLE_MAX, "O título passou do tamanho máximo."),
  body: z.string().max(BODY_MAX, "O texto passou do tamanho máximo.").refine((v) => !v.includes("\u0000"), "O texto tem um caractere inválido."),
  requiresReacceptance: z.boolean(),
  effectiveOn: z.iso.date("Informe uma data válida.").nullable(),
});
export type SaveDraftInput = z.infer<typeof saveDraftSchema>;

/** Length rules of the title/body/date live in the domain (`validatePublish`), which also answers field by field. */
export const publishSchema = z.object({
  docType: docTypeSchema,
  title: z.string().max(TITLE_MAX * 2),
  body: z.string().max(BODY_MAX * 2),
  effectiveOn: z.string().max(10),
  requiresReacceptance: z.boolean(),
});
export type PublishInput = z.infer<typeof publishSchema>;

export const cancelScheduledSchema = z.object({ docType: docTypeSchema, version: versionSchema });

export const acceptSchema = z.array(z.object({ docType: docTypeSchema, version: versionSchema })).min(1).max(DOC_TYPES.length);
