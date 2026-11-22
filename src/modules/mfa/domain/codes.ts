/**
 * D120 — the two kinds of code the super admin types: the 6-digit TOTP code from the authenticator
 * app and the single-use recovery code (XXXX-XXXX). Pure: randomness is injected.
 */

export const RECOVERY_CODE_COUNT = 10;

/** Base32 without the look-alikes 0/O and 1/I (32 symbols, so a masked random byte is unbiased). */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

function oneCode(randomBytes: (size: number) => Uint8Array): string {
  const bytes = randomBytes(CODE_LENGTH);
  const symbols = Array.from(bytes.subarray(0, CODE_LENGTH), (byte) => ALPHABET[byte & 31]).join("");
  return `${symbols.slice(0, 4)}-${symbols.slice(4)}`;
}

/** `count` distinct codes in the XXXX-XXXX format. */
export function generateRecoveryCodes(randomBytes: (size: number) => Uint8Array, count = RECOVERY_CODE_COUNT): string[] {
  const codes = new Set<string>();
  while (codes.size < count) codes.add(oneCode(randomBytes));
  return [...codes];
}

/**
 * The canonical spelling of what the person typed (any case, spaces, dash or no dash), or null when
 * it cannot be a recovery code. The canonical form is what gets digested.
 */
export function normalizeRecoveryCode(input: string): string | null {
  const squeezed = input.replace(/[\s-]+/g, "").toUpperCase();
  if (squeezed.length !== CODE_LENGTH || ![...squeezed].every((ch) => ALPHABET.includes(ch))) return null;
  return `${squeezed.slice(0, 4)}-${squeezed.slice(4)}`;
}

/** The 6 digits of an authenticator code (spaces allowed, as apps show "123 456"), or null. */
export function parseTotpCode(input: string): string | null {
  const digits = input.replace(/\s+/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}
