import { z } from "zod";
import { parseCpf, type Cpf } from "@/shared/domain/cpf";

/**
 * Password policy — mirrors Supabase Auth (supabase/config.toml: minimum 10, letters and digits).
 * 72 bytes is bcrypt's limit: anything longer would be silently truncated by Auth.
 */
export const PASSWORD_MIN = 10;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Use pelo menos ${PASSWORD_MIN} caracteres.`)
  .refine((v) => new TextEncoder().encode(v).length <= 72, "Use no máximo 72 caracteres.")
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), "Misture letras e números.");

export const newPasswordSchema = z
  .object({ password: passwordSchema, passwordConfirm: z.string() })
  .refine((v) => v.password === v.passwordConfirm, { path: ["passwordConfirm"], message: "As senhas não são iguais." });

export type LoginIdentifier = { kind: "email"; email: string } | { kind: "cpf"; cpf: Cpf };

const emailSchema = z.email();

/** "E-mail ou CPF" (US2.1): anything with "@" is an email; otherwise it must be a valid CPF. */
export function parseLoginIdentifier(input: string): LoginIdentifier | null {
  const value = input.trim();
  if (value.includes("@")) {
    const email = value.toLowerCase();
    return emailSchema.safeParse(email).success && email.length <= 254 ? { kind: "email", email } : null;
  }
  const cpf = parseCpf(value);
  return cpf ? { kind: "cpf", cpf } : null;
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}
