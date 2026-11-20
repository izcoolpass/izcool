/** "dd/mm/aaaa" (or ISO "aaaa-mm-dd") → ISO date, or null when it is not a real calendar date. */
export function parseCalendarDate(input: string): string | null {
  const value = input.trim();
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const [y, m, d] = br ? [br[3], br[2], br[1]] : iso ? [iso[1], iso[2], iso[3]] : [];
  if (!y || !m || !d) return null;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(m) - 1 || date.getUTCDate() !== Number(d)) return null;
  return `${y}-${m}-${d}`;
}

/**
 * A birth date: a real calendar date between 1900-01-01 and `today` (it cannot be in the future).
 */
export function parseBirthDate(input: string, today: string): string | null {
  const out = parseCalendarDate(input);
  return out && out >= "1900-01-01" && out <= today ? out : null;
}

/** ISO date `years` after `iso` (Feb 29 rolls to Mar 1 in non-leap years, like Postgres). */
export function addYears(iso: string, years: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y + years, m - 1, d)).toISOString().slice(0, 10);
}
