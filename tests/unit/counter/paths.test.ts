import { describe, expect, it, vi } from "vitest";
import { PHOTO_PATH_PREFIX, SHIFT_COOKIE_PATH } from "@/modules/counter/domain/shift";

const KEY = Buffer.alloc(32, 7).toString("base64");
vi.mock("@/shared/infrastructure/env", () => ({ serverEnv: () => ({ COOKIE_KEYS: { k1: KEY }, COOKIE_ACTIVE_KID: "k1" }) }));

const { readPhotoLink, signPhotoLink } = await import("@/modules/counter/infrastructure/photo-link");

const PHOTO = "66666666-6666-4666-8666-666666666666";
const PARTNER = "22222222-2222-4222-8222-222222222222";
const STAFF = "33333333-3333-4333-8333-333333333333";

describe("the photo URL lives inside the shift cookie's path", () => {
  it("a cookie is only sent to URLs under its path, so the two can never drift apart", () => {
    const url = signPhotoLink(PHOTO, PARTNER, STAFF, 1_900_000_000_000);
    expect(url.startsWith(`${SHIFT_COOKIE_PATH}/`)).toBe(true);
    expect(PHOTO_PATH_PREFIX.startsWith(`${SHIFT_COOKIE_PATH}/`)).toBe(true);
    expect(SHIFT_COOKIE_PATH).toBe("/parceiro");
  });

  it("the link still verifies, bound to its photo, store and attendant", () => {
    const url = signPhotoLink(PHOTO, PARTNER, STAFF, 1_900_000_000_000);
    expect(readPhotoLink(url.slice(PHOTO_PATH_PREFIX.length + 1))).toEqual({ photoId: PHOTO, partnerId: PARTNER, staffId: STAFF, expiresAt: 1_900_000_000_000 + 10 * 60_000 });
    expect(readPhotoLink("forged.k1.token")).toBeNull();
  });
});
