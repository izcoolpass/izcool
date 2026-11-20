/** The Postgres error behind a failed statement (Drizzle wraps driver errors; the cause is the real one). */
export function pgErrorOf(error: unknown): { code?: string; hint?: string; constraint_name?: string } {
  return ((error as { cause?: unknown })?.cause ?? error) as { code?: string; hint?: string; constraint_name?: string };
}

/** A unique violation on a known constraint → the form field it belongs to; null for anything else. */
export function conflictOf(error: unknown): { conflict: Record<string, string[]> } | null {
  const e = pgErrorOf(error);
  if (e.code !== "23505") return null;
  if (e.constraint_name === "partners_cnpj_key") return { conflict: { cnpj: ["Este CNPJ já está cadastrado em outra loja."] } };
  if (e.constraint_name === "partner_staff_name_key") return { conflict: { displayName: ["Já existe um atendente com este nome na loja."] } };
  if (e.constraint_name === "partner_staff_active_pin_key") return { conflict: { pin: ["Outro atendente ativo já usa este PIN. Escolha outro."] } };
  return null;
}
