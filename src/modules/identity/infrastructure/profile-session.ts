import "server-only";
import { cookies } from "next/headers";
import { ROUTE_ACCESS } from "@/shared/config/routes";
import { AREA_HOME, findRouteRule, type Area } from "@/shared/domain/access";
import { signValue } from "@/shared/infrastructure/crypto/signed-value";
import { serverEnv } from "@/shared/infrastructure/env";
import { secureCookies } from "@/shared/infrastructure/supabase/cookie-policy";
import { fail, ok, type Result } from "@/shared/kernel/result";
import { safeReturnPath } from "@/shared/kernel/return-path";
import { areaOf, profileKey } from "../domain/profiles";
import { PROFILE_COOKIE, PROFILE_PURPOSE, sessionState } from "./guard";
import { supabaseSession } from "./supabase-session";

/** `next` is honoured only when it belongs to the chosen profile's area; else the area home. */
function destinationFor(area: Area, next: string | null): string {
  const path = safeReturnPath(next);
  const rule = path ? findRouteRule(ROUTE_ACCESS, path.split("?")[0]!) : null;
  if (path && rule?.access.kind === "area" && rule.access.areas.includes(area)) return path;
  return AREA_HOME[area];
}

/** Stores the chosen profile in a signed, HttpOnly cookie bound to the account (profile picker). */
export async function selectProfile(key: string, next: string | null): Promise<Result<{ redirectTo: string }>> {
  const state = await sessionState();
  if (state.kind !== "active") return fail("UNAUTHENTICATED");
  const profile = state.context.profiles.find((p) => profileKey(p) === key);
  if (!profile) return fail("FORBIDDEN");
  const env = serverEnv();
  (await cookies()).set(PROFILE_COOKIE, signValue(`${state.claims.accountId}|${key}`, PROFILE_PURPOSE, env.COOKIE_KEYS, env.COOKIE_ACTIVE_KID), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(env.NEXT_PUBLIC_SITE_URL),
  });
  return ok({ redirectTo: destinationFor(areaOf(profile), next) });
}

/** Where a signed-in user with an already-resolved single profile should land. */
export function homeFor(area: Area, next: string | null): string {
  return destinationFor(area, next);
}

/** Sign out of this device: Auth session + profile choice. */
export async function endSession(): Promise<void> {
  await supabaseSession.signOut("local");
  (await cookies()).delete(PROFILE_COOKIE);
}
