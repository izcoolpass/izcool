import "server-only";
import { headers } from "next/headers";
import { serverEnv } from "../env";
import { clientIp } from "./client-ip";

export interface RequestContext {
  ip: string | null;
  userAgent: string | null;
}

/** Trusted IP and user agent of the current request (Server Components, Actions, Route Handlers). */
export async function requestContext(): Promise<RequestContext> {
  const h = await headers();
  return {
    ip: clientIp(h, serverEnv().TRUSTED_IP_HEADER),
    userAgent: h.get("user-agent")?.slice(0, 400) ?? null,
  };
}
