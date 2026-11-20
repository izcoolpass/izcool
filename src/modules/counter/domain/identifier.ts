import { onlyDigits, parseCpf } from "@/shared/domain/cpf";
import { parseMemberCode } from "@/shared/domain/member-code";

/**
 * The single field at the counter (D06, US8.2): a CPF or a member code. Anything with a letter is a
 * code; digits only are a CPF. Anything else is refused before any lookup, and the refusal says
 * nothing about whether such a person exists.
 */
export type CounterTarget = { kind: "cpf"; cpf: string } | { kind: "member_code"; code: string };

export function parseCounterInput(raw: string): CounterTarget | null {
  const text = raw.trim();
  if (text === "" || text.length > 40) return null;
  if (/[A-Za-z]/.test(text)) {
    const code = parseMemberCode(text);
    return code ? { kind: "member_code", code } : null;
  }
  const digits = onlyDigits(text);
  const cpf = digits.length === 11 ? parseCpf(digits) : null;
  return cpf ? { kind: "cpf", cpf } : null;
}
