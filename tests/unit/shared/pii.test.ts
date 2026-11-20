import { describe, expect, it } from "vitest";
import { decrypt, digest, encrypt, keyIdOf } from "@/shared/infrastructure/crypto/pii";

const k1 = Buffer.alloc(32, 1).toString("base64");
const k2 = Buffer.alloc(32, 2).toString("base64");
const ring = { k1, k2 };

describe("PII encryption (AES-256-GCM, D72)", () => {
  it("round-trips and never repeats a ciphertext", () => {
    const a = encrypt("52998224725", ring, "k1", "members.cpf");
    const b = encrypt("52998224725", ring, "k1", "members.cpf");
    expect(a).not.toBe(b);
    expect(a).not.toContain("52998224725");
    expect(decrypt(a, ring, "members.cpf")).toBe("52998224725");
  });

  it("supports rotation: old values stay readable after the active key changes", () => {
    const old = encrypt("123", ring, "k1");
    const fresh = encrypt("123", ring, "k2");
    expect(keyIdOf(old)).toBe("k1");
    expect(keyIdOf(fresh)).toBe("k2");
    expect(decrypt(old, ring)).toBe("123");
  });

  it("rejects tampering, the wrong context (AAD) and unknown keys", () => {
    const sealed = encrypt("segredo", ring, "k1", "ctx-a");
    const parts = sealed.split(":");
    parts[3] = Buffer.from("xxxxxxx").toString("base64url");
    expect(() => decrypt(parts.join(":"), ring, "ctx-a")).toThrow();
    expect(() => decrypt(sealed, ring, "ctx-b")).toThrow();
    expect(() => decrypt(sealed, { k2 })).toThrow(/unknown key id/);
    expect(() => decrypt("garbage", ring)).toThrow(/malformed/);
  });

  it("treats prototype member names as unknown key ids (OPS-8)", () => {
    const parts = encrypt("segredo", ring, "k1").split(":");
    for (const kid of ["constructor", "__proto__", "toString"]) {
      parts[1] = kid;
      expect(() => decrypt(parts.join(":"), ring)).toThrow(/unknown key id/);
      expect(() => encrypt("x", ring, kid)).toThrow(/unknown key id/);
    }
  });

  it("rejects a truncated authentication tag", () => {
    const parts = encrypt("segredo", ring, "k1").split(":");
    parts[4] = Buffer.from(parts[4]!, "base64url").subarray(0, 4).toString("base64url");
    expect(() => decrypt(parts.join(":"), ring)).toThrow(/malformed/);
  });
});

describe("lookup digests (HMAC-SHA256)", () => {
  it("is deterministic, 64 hex chars, and domain-separated", () => {
    const cpf = digest("52998224725", k1, "cpf");
    expect(cpf).toMatch(/^[0-9a-f]{64}$/);
    expect(digest("52998224725", k1, "cpf")).toBe(cpf);
    expect(digest("52998224725", k1, "counter_input")).not.toBe(cpf);
    expect(digest("52998224725", k2, "cpf")).not.toBe(cpf);
  });

  it("refuses a short key", () => {
    expect(() => digest("x", Buffer.alloc(16).toString("base64"), "pin")).toThrow(/32 bytes/);
  });
});
