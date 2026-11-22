import "server-only";
import { parseServerEnv, type ServerEnv } from "./schema";

let cached: ServerEnv | undefined;

/** Validated server environment. Throws on first access if anything is missing or malformed. */
export function serverEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}

export type { ServerEnv } from "./schema";

/** D121: true only on the demo deployment. Adapters that send e-mail or take uploads refuse in it. */
export function isDemoMode(): boolean {
  return serverEnv().DEMO_MODE === "on";
}
