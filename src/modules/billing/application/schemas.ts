import { z } from "zod";
import { parseBrl } from "@/shared/domain/money";
import { BULLET_LENGTH, BULLET_MAX, DEPENDENTS_MAX, DESCRIPTION_MAX, parseBullets, PLAN_ID_PATTERN } from "../domain/pricing";

const PRICE_MAX_CENTS = 10_000_000; // R$ 100.000,00

/** "1.290,00" or "R$ 12" to centavos, with a pt-BR message. */
const price = (label: string) =>
  z.string().transform((value, ctx) => {
    const parsed = parseBrl(value);
    if (parsed === null || parsed > PRICE_MAX_CENTS) {
      ctx.addIssue({ code: "custom", message: `${label}: informe um valor como 1.290,00 (até 100.000,00).` });
      return z.NEVER;
    }
    return parsed as number;
  });

/** A whole number typed by a person ("1.000" or "500"). */
const whole = (label: string, min: number, max: number) =>
  z.string().transform((value, ctx) => {
    const text = value.trim().replace(/\./g, "");
    const n = /^\d{1,9}$/.test(text) ? Number(text) : NaN;
    if (!Number.isInteger(n) || n < min || n > max) {
      ctx.addIssue({ code: "custom", message: `${label}: informe um número inteiro de ${min} a ${max}.` });
      return z.NEVER;
    }
    return n;
  });

const bullets = z
  .string()
  .max(2000, "Os destaques passaram do tamanho máximo.")
  .transform((text, ctx) => {
    const list = parseBullets(text);
    if (list.length > BULLET_MAX) ctx.addIssue({ code: "custom", message: `Use no máximo ${BULLET_MAX} destaques.` });
    if (list.some((b) => b.length > BULLET_LENGTH)) ctx.addIssue({ code: "custom", message: `Cada destaque tem no máximo ${BULLET_LENGTH} caracteres.` });
    return list;
  });

export const planWriteSchema = z.object({
  name: z.string().trim().min(2, "O nome precisa de ao menos 2 letras.").max(60, "O nome passou de 60 caracteres."),
  monthlyPrice: price("Valor mensal"),
  maxMembers: whole("Limite de membros", 1, 1_000_000),
  description: z
    .string()
    .trim()
    .max(DESCRIPTION_MAX, `A descrição passou de ${DESCRIPTION_MAX} caracteres.`)
    .transform((v) => (v === "" ? null : v)),
  bullets,
  isPublic: z.boolean(),
  sortOrder: whole("Ordem", 0, 1000),
});
export type PlanWriteInput = z.infer<typeof planWriteSchema>;

export const planIdSchema = z.string().regex(PLAN_ID_PATTERN, "Use de 2 a 40 letras minúsculas, números ou sublinhado.");
export const createPlanSchema = planWriteSchema.extend({ id: planIdSchema });

export const pricesSchema = z
  .object({
    showPublicPrices: z.boolean(),
    dependentPackPrice: z.string().transform((value, ctx) => {
      if (value.trim() === "") return null;
      const parsed = parseBrl(value);
      if (parsed === null || parsed > PRICE_MAX_CENTS) {
        ctx.addIssue({ code: "custom", message: "Pacote de dependentes: informe um valor como 49,90 (até 100.000,00) ou deixe em branco." });
        return z.NEVER;
      }
      return parsed as number;
    }),
    freeDependents: whole("Dependentes sem custo", 0, DEPENDENTS_MAX),
    packSize: whole("Tamanho do pacote", 1, DEPENDENTS_MAX),
  })
  .refine((v) => v.freeDependents + v.packSize <= DEPENDENTS_MAX, {
    path: ["packSize"],
    message: `Dependentes sem custo mais o pacote não passam de ${DEPENDENTS_MAX}.`,
  });
export type PricesInput = z.infer<typeof pricesSchema>;
