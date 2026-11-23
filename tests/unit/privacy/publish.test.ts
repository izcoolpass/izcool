import { describe, expect, it } from "vitest";
import { addDays, normalizeBody, saoPauloToday, validatePublish, versionName } from "@/modules/privacy";

const NOW = new Date("2026-11-23T15:00:00Z");
const base = { title: "Termos de Uso", body: "Texto.", effectiveOn: "2026-11-23" };

describe("version naming (D126)", () => {
  it("uses the date, then .2, .3 when taken", () => {
    expect(versionName("2026-12-01", [])).toBe("2026-12-01");
    expect(versionName("2026-12-01", ["2026-12-01"])).toBe("2026-12-01.2");
    expect(versionName("2026-12-01", ["2026-12-01", "2026-12-01.2"])).toBe("2026-12-01.3");
    expect(versionName("2026-12-01", ["2026-11-30"])).toBe("2026-12-01");
  });
});

describe("publish validation (D126)", () => {
  it("reads today in America/Sao_Paulo, not UTC", () => {
    expect(saoPauloToday(new Date("2026-11-24T01:30:00Z"))).toBe("2026-11-23");
    expect(saoPauloToday(new Date("2026-11-24T03:30:00Z"))).toBe("2026-11-24");
  });

  it("accepts today as immediate and a future date as scheduled", () => {
    expect(validatePublish(base, NOW)).toEqual({ ok: true, value: { ...base, immediate: true } });
    expect(validatePublish({ ...base, effectiveOn: "2026-12-10" }, NOW)).toMatchObject({ ok: true, value: { immediate: false } });
  });

  it("refuses a past date and a date beyond 365 days", () => {
    expect(validatePublish({ ...base, effectiveOn: "2026-11-22" }, NOW)).toMatchObject({ ok: false, fields: { effectiveOn: expect.any(Array) } });
    expect(validatePublish({ ...base, effectiveOn: addDays("2026-11-23", 365) }, NOW).ok).toBe(true);
    expect(validatePublish({ ...base, effectiveOn: addDays("2026-11-23", 366) }, NOW).ok).toBe(false);
    expect(validatePublish({ ...base, effectiveOn: "not-a-date" }, NOW).ok).toBe(false);
  });

  it("refuses an empty body, a short title and a NUL character", () => {
    expect(validatePublish({ ...base, body: "  \n " }, NOW)).toMatchObject({ ok: false, fields: { body: expect.any(Array) } });
    expect(validatePublish({ ...base, title: "ab" }, NOW)).toMatchObject({ ok: false, fields: { title: expect.any(Array) } });
    expect(validatePublish({ ...base, body: "a\u0000b" }, NOW).ok).toBe(false);
  });

  it("normalises line endings and trims the ends of the body", () => {
    expect(normalizeBody("\r\nA\r\n\r\nB\r\n")).toBe("A\n\nB");
  });
});
