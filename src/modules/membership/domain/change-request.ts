import { z } from "zod";
import { parseCpf } from "@/shared/domain/cpf";
import { parseCalendarDate } from "@/shared/domain/date";
import { singleLineText } from "@/shared/domain/text";

/** US3.4: a member may ask to correct only these fields of their own card (D128 added the birth date). */
export const CHANGE_FIELDS = ["full_name", "cpf", "birth_date"] as const;
export type ChangeField = (typeof CHANGE_FIELDS)[number];

export const CHANGE_FIELD_LABEL: Record<ChangeField, string> = { full_name: "Nome completo", cpf: "CPF", birth_date: "Data de nascimento" };

/** How a field reads mid-sentence ("um pedido de correção de CPF"). */
export const CHANGE_FIELD_NOUN: Record<ChangeField, string> = { full_name: "nome", cpf: "CPF", birth_date: "data de nascimento" };

export type ReviewStatus = "pending" | "approved" | "rejected";

const normalizedName = singleLineText;

/**
 * The requested value, normalized the way the registry stores it: a name with collapsed spaces
 * (same rules as registration), a CPF as 11 digits with valid check digits, or a birth date as ISO "aaaa-mm-dd" (a real day from 1900 on;
 * the future is refused by the use case, which knows today).
 */
export const changeRequestInput = z
  .object({
    field: z.enum(CHANGE_FIELDS, { error: "Escolha o dado que você quer corrigir." }),
    value: z.string().max(120, "Use no máximo 120 caracteres."),
  })
  .transform((raw, ctx) => {
    if (raw.field === "cpf") {
      const cpf = parseCpf(raw.value);
      if (!cpf) ctx.addIssue({ code: "custom", path: ["value"], message: "Informe um CPF válido." });
      return { field: raw.field, value: cpf ?? "" };
    }
    if (raw.field === "birth_date") {
      const date = parseCalendarDate(raw.value);
      if (!date || date < "1900-01-01") ctx.addIssue({ code: "custom", path: ["value"], message: "Informe uma data de nascimento válida (dd/mm/aaaa)." });
      return { field: raw.field, value: date ?? "" };
    }
    const name = normalizedName(raw.value);
    if (name.length < 3) ctx.addIssue({ code: "custom", path: ["value"], message: "Informe o nome completo." });
    return { field: raw.field, value: name };
  });
export type ChangeRequestInput = z.infer<typeof changeRequestInput>;

export const reviewInput = z.discriminatedUnion("decision", [
  z.object({ requestId: z.uuid(), decision: z.literal("approve") }),
  z.object({
    requestId: z.uuid(),
    decision: z.literal("reject"),
    reason: z.string().trim().min(3, "Explique o motivo (mínimo 3 caracteres).").max(280, "Use no máximo 280 caracteres."),
  }),
]);
export type ReviewInput = z.infer<typeof reviewInput>;
