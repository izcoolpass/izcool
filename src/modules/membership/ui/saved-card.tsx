"use client";

import { useEffect } from "react";
import { SAVED_CARD_KEY, type SavedCard } from "../domain/saved-card";

/** Storage can be off (private mode, full disk): the card simply is not saved. */
function attempt(write: (storage: Storage) => void): void {
  try {
    write(window.localStorage);
  } catch {
    // Nothing to do: the offline page then shows only "Você está sem internet".
  }
}

/**
 * Keeps the carteirinha salva up to date on every online view of the card (D93). `card` null means
 * this profile has no card, so any older copy goes.
 */
export function SavedCardWriter({ card }: { card: Omit<SavedCard, "v" | "savedAt"> | null }) {
  useEffect(() => {
    attempt((storage) => {
      if (!card) storage.removeItem(SAVED_CARD_KEY);
      else storage.setItem(SAVED_CARD_KEY, JSON.stringify({ v: 1, savedAt: new Date().toISOString(), ...card } satisfies SavedCard));
    });
  }, [card]);
  return null;
}

/**
 * On the sign-in page (which only renders signed out) and on /acesso-negado (suspended account,
 * BIZ-8): whoever used this phone before leaves no card.
 */
export function SavedCardEraser() {
  useEffect(() => attempt((storage) => storage.removeItem(SAVED_CARD_KEY)), []);
  return null;
}
