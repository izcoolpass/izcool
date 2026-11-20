import { onlyDigits } from "./cpf";

/**
 * 31-character alphabet with no ambiguous glyphs (no 0/O, 1/I/L): codes are read aloud at the
 * counter and printed on paper. Shared by member codes and activation codes.
 */
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export const MEMBER_CODE_PREFIX = /^[A-Z0-9]{2,6}$/;
const SUFFIX_LENGTH = 5;
const MEMBER_CODE = new RegExp(`^([A-Z0-9]{2,6})-([${CODE_ALPHABET}]{${SUFFIX_LENGTH}})$`);

export type MemberCode = string & { readonly __brand: "MemberCode" };

export function isValidMemberCodePrefix(prefix: string): boolean {
  return MEMBER_CODE_PREFIX.test(prefix);
}

/**
 * Accepts what an attendant types: any case, spaces, with or without the hyphen
 * ("knn 7f4k2", "KNN7F4K2", "KNN-7F4K2"). Returns the canonical `PREFIX-XXXXX` or null.
 */
export function parseMemberCode(input: string): MemberCode | null {
  const compact = input.toUpperCase().replace(/[\s.]+/g, "");
  const candidate = compact.includes("-")
    ? compact
    : compact.length > SUFFIX_LENGTH
      ? `${compact.slice(0, -SUFFIX_LENGTH)}-${compact.slice(-SUFFIX_LENGTH)}`
      : compact;
  return MEMBER_CODE.test(candidate) ? (candidate as MemberCode) : null;
}

export function randomCode(length: number, random: (max: number) => number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[random(CODE_ALPHABET.length)];
  return out;
}

export type CounterIdentifier = { kind: "cpf"; value: string } | { kind: "member_code"; value: MemberCode };

/**
 * The counter has ONE field (D06). Eleven digits (masked or not) is a CPF; anything that parses
 * as a member code is a code. The CPF is not validated here — an invalid CPF is simply "not found",
 * so the response never reveals which rule failed.
 */
export function classifyCounterInput(input: string): CounterIdentifier | null {
  const trimmed = input.trim();
  if (/^[\d.\-\s]+$/.test(trimmed) && onlyDigits(trimmed).length === 11) {
    return { kind: "cpf", value: onlyDigits(trimmed) };
  }
  const code = parseMemberCode(trimmed);
  return code ? { kind: "member_code", value: code } : null;
}
