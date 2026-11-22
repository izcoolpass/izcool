import "server-only";
import { createHmac } from "node:crypto";

/**
 * D121: the password of a fictional demo account, derived from `DEMO_LOGIN_SECRET` so nothing fixed
 * lives in the code (V06). scripts/lib/demo-login.mjs reimplements this byte for byte: change both.
 * "Dz" + 32 base64url chars + "9" = 35 chars with upper, lower and digit.
 */
export function demoPassword(secret: string, email: string): string {
  const mac = createHmac("sha256", Buffer.from(secret, "utf8")).update(`izcool-demo-login\u0000${email}`, "utf8").digest("base64url");
  return `Dz${mac.slice(0, 32)}9`;
}
