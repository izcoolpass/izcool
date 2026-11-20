import { describe, expect, it } from "vitest";
import { dayLabel, firstValues, memberHistoryQuery, parsePeriod, storeHistoryQuery, todayIn } from "@/modules/history/domain/period";

const TODAY = "2026-11-15";
const ZONE = "America/Sao_Paulo";

describe("parsePeriod", () => {
  it("defaults to today and the 29 days before it, without a notice", () => {
    expect(parsePeriod({}, TODAY, ZONE)).toEqual({ from: "2026-10-17", to: TODAY, timeZone: ZONE, fellBack: false });
  });

  it("accepts a valid range, both ends included", () => {
    expect(parsePeriod({ de: "2026-01-01", ate: "2026-01-31" }, TODAY, ZONE)).toEqual({ from: "2026-01-01", to: "2026-01-31", timeZone: ZONE, fellBack: false });
    expect(parsePeriod({ de: "2026-11-15", ate: "2026-11-15" }, TODAY, ZONE).fellBack).toBe(false);
  });

  it("allows exactly 366 days and refuses 367", () => {
    expect(parsePeriod({ de: "2025-11-15", ate: "2026-11-15" }, TODAY, ZONE).fellBack).toBe(false); // 366 days, both ends counted
    const longer = parsePeriod({ de: "2025-11-14", ate: "2026-11-15" }, TODAY, ZONE);
    expect(longer).toMatchObject({ from: "2026-10-17", to: TODAY, fellBack: true });
  });

  it.each([
    ["reversed", { de: "2026-02-01", ate: "2026-01-01" }],
    ["not a date", { de: "ontem", ate: "2026-01-01" }],
    ["a day that does not exist", { de: "2026-02-30", ate: "2026-03-05" }],
    ["only one end", { de: "2026-01-01" }],
    ["empty text", { de: "", ate: "" }],
  ])("falls back and says so when it is %s", (_, raw) => {
    expect(parsePeriod(raw, TODAY, ZONE)).toMatchObject({ from: "2026-10-17", to: TODAY, fellBack: true });
  });

  it("walks over month and year ends", () => {
    expect(parsePeriod({}, "2026-01-10", ZONE).from).toBe("2025-12-12");
  });
});

describe("todayIn", () => {
  it("reads the calendar day in the zone, not the server's", () => {
    const instant = new Date("2026-11-16T01:30:00Z"); // 22:30 on the 15th in São Paulo
    expect(todayIn("America/Sao_Paulo", instant)).toBe("2026-11-15");
    expect(todayIn("UTC", instant)).toBe("2026-11-16");
  });
});

describe("queries", () => {
  it("never fails on a bad page and keeps it a positive integer", () => {
    expect(memberHistoryQuery.parse({})).toEqual({ pagina: 1 });
    expect(memberHistoryQuery.parse({ pagina: "0" })).toEqual({ pagina: 1 });
    expect(memberHistoryQuery.parse({ pagina: "-3" })).toEqual({ pagina: 1 });
    expect(memberHistoryQuery.parse({ pagina: "abc" })).toEqual({ pagina: 1 });
    expect(memberHistoryQuery.parse({ pagina: "3" })).toEqual({ pagina: 3 });
  });

  it("ignores a status that is not approved or cancelled (denied is never listed)", () => {
    expect(storeHistoryQuery.parse({ situacao: "denied" }).situacao).toBeUndefined();
    expect(storeHistoryQuery.parse({ situacao: "cancelled" }).situacao).toBe("cancelled");
  });

  it("drops text longer than a date instead of failing", () => {
    expect(storeHistoryQuery.parse({ de: "x".repeat(500) }).de).toBeUndefined();
  });
});

describe("helpers", () => {
  it("labels a day the Brazilian way", () => expect(dayLabel("2026-11-05")).toBe("05/11/2026"));
  it("takes the first value of a repeated parameter", () => {
    expect(firstValues({ de: ["2026-01-01", "x"], pagina: "2", vazio: undefined })).toEqual({ de: "2026-01-01", pagina: "2", vazio: undefined });
  });
});
