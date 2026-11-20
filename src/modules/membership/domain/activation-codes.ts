import { z } from "zod";
import { ACTIVATION_CODE_LENGTH } from "@/shared/domain/activation-code";
import { CODE_ALPHABET } from "@/shared/domain/member-code";
import { REGISTRABLE_KINDS } from "./member";

/** US3.5: at most 500 printable codes per batch; each one is valid for 30 days (US2.3). */
export const MAX_CODE_BATCH = 500;
export const CODE_VALID_DAYS = 30;

/** `randomIndex(n)` must return a uniform integer in [0, n) — `crypto.randomInt` in production. */
export function generateActivationCode(randomIndex: (n: number) => number): string {
  let code = "";
  for (let i = 0; i < ACTIVATION_CODE_LENGTH; i++) code += CODE_ALPHABET[randomIndex(CODE_ALPHABET.length)];
  return code;
}

export const issueCodesInput = z.object({
  kind: z.enum(REGISTRABLE_KINDS, { error: "Escolha alunos ou funcionários." }),
  classGroup: z
    .string()
    .trim()
    .max(60, "Use no máximo 60 caracteres.")
    .transform((v) => (v === "" ? null : v)),
  quantity: z.coerce
    .number({ error: "Informe quantos códigos gerar." })
    .int("Informe um número inteiro.")
    .min(1, "Gere pelo menos 1 código.")
    .max(MAX_CODE_BATCH, `Gere no máximo ${MAX_CODE_BATCH} códigos por vez.`),
  // Explicit opt-in only: replacing invalidates slips that may already be in students' hands.
  replace: z.string().transform((v) => v === "on" || v === "true"),
})
  // Class groups exist only for students: a filter sent with employees would silently match no one.
  .transform((input) => (input.kind === "student" ? input : { ...input, classGroup: null }));
export type IssueCodesInput = z.infer<typeof issueCodesInput>;
