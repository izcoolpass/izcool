import { describe, expect, it } from "vitest";
import { generateRecoveryCodes, normalizeRecoveryCode, parseTotpCode, RECOVERY_CODE_COUNT } from "@/modules/mfa/domain/codes";

/** Deterministic pseudo-random bytes (xorshift32), so tests are repeatable and codes do not cycle. */
function counterBytes() {
  let x = 123456789;
  return (size: number) =>
    Uint8Array.from({ length: size }, () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) & 255;
    });
}

describe("generateRecoveryCodes", () => {
  it("makes ten distinct XXXX-XXXX codes without look-alike characters", () => {
    const codes = generateRecoveryCodes(counterBytes());
    expect(codes).toHaveLength(RECOVERY_CODE_COUNT);
    expect(new Set(codes).size).toBe(RECOVERY_CODE_COUNT);
    for (const code of codes) expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  });

  it("keeps drawing until the codes are distinct", () => {
    let call = 0;
    const repeating = (size: number) => new Uint8Array(size).fill(Math.floor(call++ / 3)); // each value comes back three times
    expect(new Set(generateRecoveryCodes(repeating, 4)).size).toBe(4);
  });

  it("can reach every symbol (32 symbols, one byte each, masked)", () => {
    const bytes = Uint8Array.from({ length: 32 }, (_, i) => i + 32 * (i % 3)); // masking drops the high bits
    let offset = 0;
    const seen = generateRecoveryCodes((size) => {
      const slice = bytes.slice(offset, offset + size);
      offset += size;
      return slice;
    }, 4).join("").replace(/-/g, "");
    expect(new Set(seen).size).toBe(32);
  });
});

describe("normalizeRecoveryCode", () => {
  it("accepts the canonical form", () => expect(normalizeRecoveryCode("ABCD-2345")).toBe("ABCD-2345"));
  it("accepts lowercase", () => expect(normalizeRecoveryCode("abcd-2345")).toBe("ABCD-2345"));
  it("accepts a missing dash", () => expect(normalizeRecoveryCode("abcd2345")).toBe("ABCD-2345"));
  it("accepts spaces anywhere", () => expect(normalizeRecoveryCode("  abcd 2345 \n")).toBe("ABCD-2345"));
  it("rejects wrong lengths", () => {
    expect(normalizeRecoveryCode("ABCD-234")).toBeNull();
    expect(normalizeRecoveryCode("ABCD-23456")).toBeNull();
    expect(normalizeRecoveryCode("")).toBeNull();
  });
  it("rejects characters outside the alphabet (0, O, 1, I and symbols)", () => {
    expect(normalizeRecoveryCode("ABCD-0345")).toBeNull();
    expect(normalizeRecoveryCode("ABCD-O345")).toBeNull();
    expect(normalizeRecoveryCode("ABCD-1345")).toBeNull();
    expect(normalizeRecoveryCode("ABCD-I345")).toBeNull();
    expect(normalizeRecoveryCode("ABCD-23$5")).toBeNull();
  });
  it("gives one canonical spelling for the digest", () => {
    expect(normalizeRecoveryCode("wxyz 9876")).toBe(normalizeRecoveryCode("WXYZ-9876"));
  });
});

describe("parseTotpCode", () => {
  it("accepts six digits, with the space some apps show", () => {
    expect(parseTotpCode("123456")).toBe("123456");
    expect(parseTotpCode("123 456")).toBe("123456");
  });
  it("rejects anything else", () => {
    for (const bad of ["12345", "1234567", "12345a", "", "ABCD-2345"]) expect(parseTotpCode(bad)).toBeNull();
  });
});
