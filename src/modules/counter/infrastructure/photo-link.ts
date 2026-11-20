import "server-only";
import { signValue, verifyValue } from "@/shared/infrastructure/crypto/signed-value";
import { serverEnv } from "@/shared/infrastructure/env";
import { PHOTO_PATH_PREFIX, PHOTO_TOKEN_MS } from "../domain/shift";

const PURPOSE = "counter_photo";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PhotoLink {
  photoId: string;
  partnerId: string;
  staffId: string;
  expiresAt: number;
}

/** `/parceiro/balcao/foto/<token>` (inside the shift cookie's path): bound to one photo, one store and one attendant, for ten minutes. */
export function signPhotoLink(photoId: string, partnerId: string, staffId: string, now: number): string {
  const env = serverEnv();
  return `${PHOTO_PATH_PREFIX}/${signValue([photoId, partnerId, staffId, now + PHOTO_TOKEN_MS].join("|"), PURPOSE, env.COOKIE_KEYS, env.COOKIE_ACTIVE_KID)}`;
}

export function readPhotoLink(token: string): PhotoLink | null {
  const value = verifyValue(token, PURPOSE, serverEnv().COOKIE_KEYS);
  const [photoId, partnerId, staffId, exp] = value?.split("|") ?? [];
  const expiresAt = Number(exp);
  if (![photoId, partnerId, staffId].every((id) => id !== undefined && UUID.test(id)) || !Number.isSafeInteger(expiresAt)) return null;
  return { photoId: photoId!, partnerId: partnerId!, staffId: staffId!, expiresAt };
}
