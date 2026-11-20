import { createHmac } from "node:crypto";
import type { Keyring } from "./pii";
import { safeEqual } from "./timing-safe";

/**
 * Tamper-evident (not secret) cookie values: `<b64url payload>.<kid>.<b64url HMAC-SHA256>`.
 * The key id allows rotation — old cookies stay valid while their key is in the ring.
 * `purpose` is mixed into the MAC so a value signed for one cookie never verifies as another.
 */
function mac(key: string, purpose: string, payload: string): string {
  return createHmac("sha256", Buffer.from(key, "base64")).update(`${purpose}\u0000${payload}`, "utf8").digest("base64url");
}

export function signValue(value: string, purpose: string, ring: Keyring, activeKid: string): string {
  const key = Object.hasOwn(ring, activeKid) ? ring[activeKid] : undefined;
  if (!key) throw new Error(`unknown key id: ${activeKid}`);
  const payload = Buffer.from(value, "utf8").toString("base64url");
  return `${payload}.${activeKid}.${mac(key, purpose, payload)}`;
}

export function verifyValue(token: string | null | undefined, purpose: string, ring: Keyring): string | null {
  if (!token || token.length > 1024) return null;
  const [payload, kid, signature, extra] = token.split(".");
  if (!payload || !kid || !signature || extra !== undefined) return null;
  // Own keys only: a kid of "constructor" or "__proto__" must fail closed, not reach Buffer.from (OPS-8).
  const key = Object.hasOwn(ring, kid) ? ring[kid] : undefined;
  if (typeof key !== "string" || !key || !safeEqual(signature, mac(key, purpose, payload))) return null;
  return Buffer.from(payload, "base64url").toString("utf8");
}
