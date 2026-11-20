import { DAY_LABEL, DAYS, type Day, type OpeningHours } from "./location";

/** Opening hours in words, and whether a store is open right now. Pure. */

export interface HoursGroup {
  /** "Seg–Sex", "Sáb", "Dom". */
  days: string;
  /** "08:00–18:00", or "fechado". */
  hours: string;
  closed: boolean;
}

const SHORT = (day: Day) => DAY_LABEL[day].slice(0, 3);

/** The first interval of a day as "08:00–18:00", or null when it is closed. Several intervals are joined with " e ". */
function dayText(hours: OpeningHours, day: Day): string | null {
  const intervals = hours[day];
  return intervals?.length ? intervals.map(([from, to]) => `${from}–${to}`).join(" e ") : null;
}

/** Groups consecutive days with the same hours: "Seg–Sex 08:00–18:00", "Sáb 08:00–12:00", "Dom fechado". */
export function groupOpeningHours(hours: OpeningHours): HoursGroup[] {
  const groups: { start: Day; end: Day; text: string | null }[] = [];
  for (const day of DAYS) {
    const text = dayText(hours, day);
    const last = groups.at(-1);
    if (last && last.text === text) last.end = day;
    else groups.push({ start: day, end: day, text });
  }
  return groups.map((g) => ({
    days: g.start === g.end ? SHORT(g.start) : `${SHORT(g.start)}–${SHORT(g.end)}`,
    hours: g.text ?? "fechado",
    closed: g.text === null,
  }));
}

export function hasOpeningHours(hours: OpeningHours): boolean {
  return DAYS.some((d) => hours[d]?.length);
}

const WEEKDAY_TO_DAY: Record<string, Day> = { Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu", Fri: "fri", Sat: "sat", Sun: "sun" };

export type OpenNow = { state: "open"; until: string } | { state: "closed" };

/** Open or closed at `now` in `timeZone`; null when no hours were given. */
export function openStatusAt(hours: OpeningHours, timeZone: string, now: Date): OpenNow | null {
  if (!hasOpeningHours(hours)) return null;
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = WEEKDAY_TO_DAY[get("weekday")];
  if (!day) return null;
  const time = `${get("hour")}:${get("minute")}`;
  const current = hours[day]?.find(([from, to]) => from <= time && time < to);
  return current ? { state: "open", until: current[1] } : { state: "closed" };
}
