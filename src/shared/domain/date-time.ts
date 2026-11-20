/** "11h" or "11h30". */
export function hourLabel(value: string): string {
  const [h = "0", m = "00"] = value.split(":");
  return m === "00" ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

/** A date and time in the school's time zone: "12/11, 18h" (or "12/11/2027, 18h" in another year). */
export function dateTimeLabel(instant: string | Date, timeZone: string, now: Date = new Date()): string {
  const at = typeof instant === "string" ? new Date(instant) : instant;
  const parts = new Intl.DateTimeFormat("pt-BR", { timeZone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const year = new Intl.DateTimeFormat("pt-BR", { timeZone, year: "numeric" }).format(now);
  const date = `${get("day")}/${get("month")}${get("year") === year ? "" : `/${get("year")}`}`;
  return `${date}, ${hourLabel(`${get("hour")}:${get("minute")}`)}`;
}

