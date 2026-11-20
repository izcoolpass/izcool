import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Constant-time string comparison (SPECKS V27). Both sides are hashed first so inputs of
 * different length never short-circuit and the comparison is always over 32 bytes.
 */
export function safeEqual(a: string, b: string): boolean {
  const da = createHash("sha256").update(a, "utf8").digest();
  const db = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(da, db);
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
