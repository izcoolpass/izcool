import { z } from "zod";

/** A Next search param is `string | string[] | undefined`; the first value is the one that counts. */
export type SearchParams = Record<string, string | string[] | undefined>;

/** A trimmed, length-capped text param; anything missing or malformed becomes "". */
export const textParam = (max: number) =>
  z
    .preprocess((v) => (Array.isArray(v) ? v[0] : v), z.string().transform((s) => s.trim().slice(0, max)))
    .catch("");
