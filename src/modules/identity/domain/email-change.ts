import { DEFAULT_TIME_ZONE } from "@/shared/domain/time-zone";

/** D115: a person may change their login e-mail once every 30 days. The database enforces it too. */
export const EMAIL_CHANGE_COOLDOWN_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** When the next change is allowed, or null when it is allowed now. */
export function nextEmailChangeAt(lastChangedAt: Date | null, now: Date): Date | null {
  if (!lastChangedAt) return null;
  const next = new Date(lastChangedAt.getTime() + EMAIL_CHANGE_COOLDOWN_DAYS * DAY_MS);
  return next.getTime() > now.getTime() ? next : null;
}

/** dd/mm/aaaa in the platform's time zone (the use case's message and the account page agree). */
export function formatEmailChangeDate(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: DEFAULT_TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}
