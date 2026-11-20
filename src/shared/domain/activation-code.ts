import { CODE_ALPHABET } from "./member-code";

/** Printed one-time activation code: 8 characters from the unambiguous alphabet, shown as XXXX-XXXX. */
export const ACTIVATION_CODE_LENGTH = 8;
const PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${ACTIVATION_CODE_LENGTH}}$`);

export type ActivationCode = string & { readonly __brand: "ActivationCode" };

export function parseActivationCode(input: string): ActivationCode | null {
  const normalized = input.toUpperCase().replace(/[\s-]+/g, "");
  return PATTERN.test(normalized) ? (normalized as ActivationCode) : null;
}

export function formatActivationCode(code: string): string {
  return code.length === ACTIVATION_CODE_LENGTH ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}
