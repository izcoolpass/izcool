import "server-only";
import { cookies } from "next/headers";
import { signValue, verifyValue } from "@/shared/infrastructure/crypto/signed-value";
import { serverEnv } from "@/shared/infrastructure/env";
import { secureCookies } from "@/shared/infrastructure/supabase/cookie-policy";
import type { ShiftCookie } from "../application/ports";
import { decodeShift, encodeShift, SHIFT_COOKIE_PATH } from "../domain/shift";

export const SHIFT_COOKIE = "up_shift";
const PURPOSE = "counter_shift";

/**
 * The shift lives in a signed, HttpOnly, SameSite=Strict session cookie scoped to the store's own
 * area. It names the attendant; it grants nothing the database does not re-check on every action.
 */
export const shiftCookie: ShiftCookie = {
  async read() {
    const env = serverEnv();
    return decodeShift(verifyValue((await cookies()).get(SHIFT_COOKIE)?.value, PURPOSE, env.COOKIE_KEYS));
  },
  async write(shift) {
    const env = serverEnv();
    (await cookies()).set(SHIFT_COOKIE, signValue(encodeShift(shift), PURPOSE, env.COOKIE_KEYS, env.COOKIE_ACTIVE_KID), {
      path: SHIFT_COOKIE_PATH, httpOnly: true, sameSite: "strict", secure: secureCookies(env.NEXT_PUBLIC_SITE_URL),
    });
  },
  async clear() {
    (await cookies()).delete({ name: SHIFT_COOKIE, path: SHIFT_COOKIE_PATH });
  },
};
