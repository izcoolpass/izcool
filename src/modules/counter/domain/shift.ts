/**
 * An attendant's shift (US8.1, D14): opened with the PIN on the store's own logged-in device, kept
 * in a signed cookie. It ends 30 minutes after the last action or 12 hours after the PIN, whichever
 * comes first. The cookie only says WHO; the database still checks that the attendant is active.
 */
export const SHIFT_IDLE_MS = 30 * 60_000;
export const SHIFT_MAX_MS = 12 * 60 * 60_000;

/**
 * The shift cookie is scoped to the store's own area, and the photo links live UNDER that path: a
 * cookie is only sent to URLs inside its path, so a photo served anywhere else would never see the
 * shift. Both come from here so they cannot drift apart (tests/unit/counter/paths.test.ts).
 */
export const SHIFT_COOKIE_PATH = "/parceiro";
export const PHOTO_PATH_PREFIX = "/parceiro/balcao/foto";

export interface Shift {
  accountId: string;
  partnerId: string;
  staffId: string;
  /** Epoch ms of the PIN and of the last action. */
  startedAt: number;
  lastAt: number;
}

export function shiftLive(shift: Pick<Shift, "startedAt" | "lastAt">, now: number): boolean {
  return now - shift.lastAt <= SHIFT_IDLE_MS && now - shift.startedAt <= SHIFT_MAX_MS && shift.lastAt >= shift.startedAt && shift.startedAt <= now + 60_000;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `accountId|partnerId|staffId|startedAt|lastAt`, or null for anything malformed. */
export function encodeShift(s: Shift): string {
  return [s.accountId, s.partnerId, s.staffId, s.startedAt, s.lastAt].join("|");
}

export function decodeShift(value: string | null): Shift | null {
  const parts = value?.split("|");
  if (!parts || parts.length !== 5) return null;
  const [accountId, partnerId, staffId, started, last] = parts as [string, string, string, string, string];
  const startedAt = Number(started);
  const lastAt = Number(last);
  if (![accountId, partnerId, staffId].every((id) => UUID.test(id)) || !Number.isSafeInteger(startedAt) || !Number.isSafeInteger(lastAt)) return null;
  return { accountId, partnerId, staffId, startedAt, lastAt };
}

/** The photo link of a result lives ten minutes (US8.2). */
export const PHOTO_TOKEN_MS = 10 * 60_000;
