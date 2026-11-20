import type { MemberStatus } from "./member";

/** What the member's card says about itself (US4.1, D89). Always shown, whatever the status. */
export type CardState =
  | "active"
  | "photo_missing"
  | "photo_pending"
  | "photo_rejected"
  | "suspended"
  | "expired"
  | "cancelled"
  | "graduated"
  | "dismissed";

export interface CardFacts {
  status: MemberStatus;
  /** `valid_until` already passed in the school's own calendar day. */
  expired: boolean;
  photo: { approved: boolean; pending: boolean; rejected: boolean };
}

/**
 * The first thing that stops the discount wins: the card's own status, then its validity, then the
 * photo (D08). An approved photo keeps the card active even while a newer one waits (D89).
 */
export function cardState({ status, expired, photo }: CardFacts): CardState {
  if (status !== "active") return status;
  if (expired) return "expired";
  if (photo.approved) return "active";
  if (photo.pending) return "photo_pending";
  return photo.rejected ? "photo_rejected" : "photo_missing";
}
