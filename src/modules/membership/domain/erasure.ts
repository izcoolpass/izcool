import { z } from "zod";
import { parseMemberCode } from "@/shared/domain/member-code";

/** Personal data is kept 12 months after the link ends (D56); the database owns the exact cutoff. */
export const RETENTION_MONTHS = 12;

/** Erasures per retention run: each is its own transaction plus a Storage call (serverless time). */
export const RETENTION_BATCH = 100;

/** Candidates shown on the screen at most; the total is always shown. */
export const RETENTION_LIST_LIMIT = 200;

export const ERASURE_REASONS = ["retention", "data_subject_request"] as const;
export type ErasureReason = (typeof ERASURE_REASONS)[number];

export const JUSTIFICATION_MAX = 500;

const memberCode = z.string().transform((v, ctx) => {
  const code = parseMemberCode(v);
  if (!code) ctx.addIssue({ code: "custom", message: "Informe o código da carteirinha, como ABC-7F4K2." });
  return code ?? "";
});

/**
 * One card, by its code. A data-subject request (LGPD art. 18-VI) needs a justification, which
 * goes to the audit trail; a retention erasure may carry one. Never more than 500 characters.
 */
export const eraseMemberInput = z
  .object({
    memberCode,
    reason: z.enum(ERASURE_REASONS, { error: "Escolha o motivo do apagamento." }),
    justification: z.string().trim().max(JUSTIFICATION_MAX, `Use no máximo ${JUSTIFICATION_MAX} caracteres.`).default(""),
  })
  .superRefine((input, ctx) => {
    if (input.reason === "data_subject_request" && input.justification.length < 3) {
      ctx.addIssue({ code: "custom", path: ["justification"], message: "Descreva o pedido do titular (mínimo 3 caracteres)." });
    }
  })
  .transform((input) => ({ ...input, justification: input.justification === "" ? null : input.justification }));
export type EraseMemberInput = z.output<typeof eraseMemberInput>;

export const KIND_LABEL = { student: "Aluno", employee: "Funcionário", dependent: "Dependente" } as const;
