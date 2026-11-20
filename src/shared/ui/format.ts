/**
 * pt-BR display formats from the design system (§ Voz e tom). Every formatter takes the time zone
 * explicitly: business windows follow the school's zone, never the server's (SPECKS V23).
 */
export const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

type DateInput = Date | string | number;
const toDate = (value: DateInput) => (value instanceof Date ? value : new Date(value));

function parts(value: DateInput, timeZone: string, options: Intl.DateTimeFormatOptions) {
  const map: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("pt-BR", { timeZone, ...options }).formatToParts(toDate(value))) {
    map[p.type] = p.value;
  }
  return map;
}

/** 26/09/2026 */
export function formatDate(value: DateInput, timeZone = DEFAULT_TIME_ZONE): string {
  const p = parts(value, timeZone, { day: "2-digit", month: "2-digit", year: "numeric" });
  return `${p.day}/${p.month}/${p.year}`;
}

/** 12/09, 12:40 */
export function formatDateTimeShort(value: DateInput, timeZone = DEFAULT_TIME_ZONE): string {
  const p = parts(value, timeZone, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${p.day}/${p.month}, ${p.hour}:${p.minute}`;
}

/** 14:32 */
export function formatTime(value: DateInput, timeZone = DEFAULT_TIME_ZONE): string {
  const p = parts(value, timeZone, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${p.hour}:${p.minute}`;
}

/** set/2026 */
export function formatMonthYear(value: DateInput, timeZone = DEFAULT_TIME_ZONE): string {
  const p = parts(value, timeZone, { month: "short", year: "numeric" });
  return `${(p.month ?? "").replace(".", "")}/${p.year}`;
}

/** 11h–15h, or 11h30–15h from "HH:MM[:SS]" strings */
export function formatHourRange(from: string, to: string): string {
  const h = (t: string) => {
    const [hh = "0", mm = "00"] = t.split(":");
    return `${Number(hh)}h${mm === "00" ? "" : mm}`;
  };
  return `${h(from)}–${h(to)}`;
}

const integer = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

/** 8.120 */
export function formatInteger(value: number): string {
  return integer.format(value);
}

/** 88,4% — `ratio` is 0..1 */
export function formatPercent(ratio: number): string {
  return percent.format(ratio);
}

/** Age in whole years on `today` in the given zone (dependents ≥18 get their own login, D03). */
export function ageOn(birthDate: string, today: DateInput = new Date(), timeZone = DEFAULT_TIME_ZONE): number {
  const p = parts(today, timeZone, { day: "2-digit", month: "2-digit", year: "numeric" });
  const [by, bm, bd] = birthDate.split("-").map(Number) as [number, number, number];
  const y = Number(p.year);
  const m = Number(p.month);
  const d = Number(p.day);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
