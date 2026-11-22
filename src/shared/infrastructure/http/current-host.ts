import "server-only";
import { headers } from "next/headers";
import type { HostKind } from "@/shared/config/hosts";
import { serverEnv } from "../env";
import { requestHostKind } from "./request-host";

/** D119: which address (app, admin, other, or single) the current request came in on. */
export async function currentHostKind(): Promise<HostKind> {
  return requestHostKind(await headers(), serverEnv());
}
