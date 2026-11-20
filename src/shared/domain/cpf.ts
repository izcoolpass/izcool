/**
 * CPF — the Brazilian national ID. 11 digits with two check digits; sequences of one repeated
 * digit are valid by arithmetic but never issued, so they are rejected. The same rule exists in
 * SQL (`app.is_valid_cpf`), and both are covered by tests.
 */
export type Cpf = string & { readonly __brand: "Cpf" };

export function onlyDigits(value: string): string {
  return value.replace(/\D+/g, "");
}

function checkDigit(digits: string, length: number): number {
  let sum = 0;
  for (let i = 0; i < length; i += 1) sum += Number(digits[i]) * (length + 1 - i);
  const rest = (sum * 10) % 11;
  return rest === 10 ? 0 : rest;
}

export function isValidCpf(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  return checkDigit(digits, 9) === Number(digits[9]) && checkDigit(digits, 10) === Number(digits[10]);
}

/** Normalizes a typed CPF (with or without mask) to its 11 digits, or null when invalid. */
export function parseCpf(value: string): Cpf | null {
  const digits = onlyDigits(value);
  return isValidCpf(digits) ? (digits as Cpf) : null;
}

/** 000.000.000-00 — for the owner's own screens and staff with reveal permission. */
export function formatCpf(cpf: string): string {
  const d = onlyDigits(cpf);
  if (d.length !== 11) return cpf;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** ***.456.789-** — the only form partners and lists ever see (D39). */
export function maskCpf(cpf: string): string {
  const d = onlyDigits(cpf);
  if (d.length !== 11) return "***.***.***-**";
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}
