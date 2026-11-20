/**
 * Carteirinha salva (D93): the copy of the member's own card the phone keeps to show without
 * internet. Only what the member needs to say their code at the counter — never the photo or the
 * CPF. public/offline.js reads the same key and shape, and drops it after SAVED_CARD_MAX_AGE_DAYS.
 */
export const SAVED_CARD_KEY = "izcool:carteirinha-salva";
export const SAVED_CARD_MAX_AGE_DAYS = 30;

export interface SavedCard {
  v: 1;
  /** ISO time of the last online view; the offline page shows it and expires the copy by it. */
  savedAt: string;
  title: string;
  fullName: string;
  schoolName: string;
  brandColor: string;
  memberCode: string;
  /** "dd/mm/aaaa" or null. */
  validUntil: string | null;
  status: { label: string; tone: "neutral" | "success" | "warning" | "danger" | "info" };
}

export function isSavedCardExpired(card: Pick<SavedCard, "savedAt">, now: Date): boolean {
  const saved = Date.parse(card.savedAt);
  return !Number.isFinite(saved) || now.getTime() - saved > SAVED_CARD_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
}
