import { onlyDigits } from "./cpf";

/**
 * CNPJ — the Brazilian company ID. 14 digits (12 + two check digits); a repeated digit is valid by
 * arithmetic but never issued, so it is rejected. The database stores only the 14 digits.
 */
function checkDigit(digits: string, length: number): number {
  const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < length; i += 1) sum += Number(digits[i]) * weights[i]!;
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

export function isValidCnpj(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;
  return checkDigit(digits, 12) === Number(digits[12]) && checkDigit(digits, 13) === Number(digits[13]);
}

/** The 14 digits of a typed CNPJ (with or without mask), or null when invalid. */
export function parseCnpj(value: string): string | null {
  const digits = onlyDigits(value);
  return isValidCnpj(digits) ? digits : null;
}

/** 12.345.678/0001-95 */
export function formatCnpj(value: string): string {
  const d = onlyDigits(value);
  if (d.length !== 14) return value;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}
