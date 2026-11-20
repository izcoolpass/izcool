import type { RateLimiter, RatePeeker, SecurityEventSink } from "@/modules/security";
import type { Analytics } from "@/shared/domain/analytics";
import type { CounterTarget } from "../domain/identifier";
import type { Shift } from "../domain/shift";
import type { DenyReason, CourtesyReason, OfferKind } from "../domain/verdict";
import type { Saving } from "../domain/savings";

/** The store's device session behind the active profile. `partnerId` comes from the profile, never from input. */
export interface CounterActor {
  accountId: string;
  requestIp: string | null;
  partnerId: string | null;
}
export type CounterDevice = CounterActor & { partnerId: string };

export interface Attendant {
  id: string;
  name: string;
  locationId: string | null;
}

export type Method = "cpf" | "member_code";

/** A verdict on the wire: instants as ISO text, so it can cross to the browser. */
export type OfferVerdictView = { ok: true } | { ok: false; reason: DenyReason; nextAt: string | null; detail: "birthday" | "first_visit" | null };

/** One offer of the store as the attendant reads it, with the verdict for this card. */
export interface OfferLine {
  benefitId: string;
  title: string;
  offerType: string;
  /** "20% de desconto", "Brinde". */
  discountText: string;
  /** "1 uso por dia por pessoa · Seg a Sex, das 11h às 15h". */
  rulesText: string;
  verdict: OfferVerdictView;
}

/** One card that matched the lookup, with every offer of the store at its school and the verdict for each. */
export interface LookupCard {
  memberId: string;
  name: string;
  code: string;
  /** ISO date; the attendant reads it as a second check next to the photo (D40). */
  birthDate: string;
  kind: "student" | "employee" | "dependent";
  schoolName: string;
  timeZone: string;
  validUntil: string | null;
  photoId: string | null;
  /** Every card-level reason that stops a discount, in the order they are told. Empty = the card is fine. */
  problems: DenyReason[];
  /** This visit would be the Nth at this store (previous approved uses + 1). */
  visitNumber: number;
  lastVisitAt: string | null;
  /** One administrative problem the attendant may waive once (US8.4), and the card has not used it yet. */
  courtesy: CourtesyReason | null;
  /** How the school records what a use saved: the typed purchase is required in "real" mode (D15). */
  valueMode: "estimated" | "real";
  offers: OfferLine[];
}

export type LookupOutcome = { blocked: { retryAfterSeconds: number; reason: "misses" | "hourly" } } | { cards: LookupCard[] };

export interface ConfirmRequest {
  memberId: string;
  benefitId: string;
  method: Method;
  /** The attendant says they compared the face with the photo. Required. */
  photoChecked: boolean;
  purchaseCents: number | null;
  courtesy: boolean;
}

/** What the second step answers: the use is recorded, or the verdict flipped (the screen turns red). */
export type UseResult =
  | { approved: true; redemptionId: string; saving: Saving; duplicate: boolean; courtesy: boolean; offerType?: OfferKind }
  | { approved: false; reason: DenyReason; nextAt: string | null; detail: "birthday" | "first_visit" | null };

/** Or the request itself cannot be honoured. */
export type ConfirmOutcome = UseResult | { rejected: "courtesy_used" | "purchase_too_high" | "purchase_required" | "benefit_not_found" | "no_shift" };

export interface RecentUse {
  id: string;
  createdAt: string;
  memberCode: string | null;
  benefitTitle: string;
  savedCents: number;
  status: "approved" | "cancelled";
  courtesy: boolean;
  /** The school's time zone, for the clock the attendant reads. */
  timeZone: string | null;
  /** The attendant may still cancel it (24 hours, D13). */
  cancellable: boolean;
}

export type CancelOutcome = "ok" | "not_found" | "too_late";

/** The two digests of one lookup. They use different HMAC domains on purpose (see `CounterDeps`). */
export interface LookupDigests {
  /** Domain `counter_input`: what the attempts log stores, for CPFs and codes alike. Never joinable to members. */
  input: string;
  /** Domain `cpf`: the members' own digest, set only for a CPF search. */
  cpf: string | null;
}

export interface CounterStore {
  attendantByPin(partnerId: string, pinDigest: string): Promise<Attendant | null>;
  /** The attendant, only while still active in a store that is itself active. */
  attendant(partnerId: string, staffId: string): Promise<Attendant | null>;
  /** Logs the attempt (HMAC of the input only) and answers, or blocks a scan (5 misses in 15 min, 120 lookups in an hour). */
  lookup(device: CounterDevice, attendant: Attendant, target: CounterTarget, digests: LookupDigests): Promise<LookupOutcome>;
  confirm(device: CounterDevice, attendant: Attendant, request: ConfirmRequest): Promise<ConfirmOutcome>;
  cancel(device: CounterDevice, attendant: Attendant, redemptionId: string, reason: string): Promise<CancelOutcome>;
  recent(device: CounterDevice, attendant: Attendant): Promise<RecentUse[]>;
}

export interface ShiftCookie {
  read(): Promise<Shift | null>;
  write(shift: Shift): Promise<void>;
  clear(): Promise<void>;
}

export interface CounterDeps {
  store: CounterStore;
  shifts: ShiftCookie;
  /** HMAC of the store and the PIN (as when the attendant was registered). */
  pinDigest(partnerId: string, pin: string): string;
  /** HMAC of what was typed, for the attempts log only (never the raw CPF or code). Its own domain, so the log cannot be joined to members. */
  inputDigest(target: CounterTarget): string;
  /** The members' CPF digest (same HMAC domain as registration), used only to search `members.cpf_digest`. */
  cpfDigest(cpf: string): string;
  /** A 10-minute link to the photo of one card, bound to this store and attendant. */
  photoLink(photoId: string, partnerId: string, staffId: string): string;
  /** The store, the attendant and the expiry inside a photo link, or null when it is not one of ours. */
  parsePhotoLink(token: string): { photoId: string; partnerId: string; staffId: string; expiresAt: number } | null;
  readPhoto(partnerId: string, photoId: string): Promise<Uint8Array<ArrayBuffer> | null>;
  now(): number;
  /** `peek` reads the PIN budget without spending it; `hit` spends it (wrong PINs only). */
  limiter: RateLimiter & RatePeeker;
  events: SecurityEventSink;
  /** Product metrics (anonymous, no personal data). Optional so tests can omit it. */
  analytics?: Analytics;
}
