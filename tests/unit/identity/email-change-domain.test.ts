import { describe, expect, it } from "vitest";
import { EMAIL_CHANGE_COOLDOWN_DAYS, formatEmailChangeDate, nextEmailChangeAt } from "@/modules/identity/domain/email-change";

const NOW = new Date("2026-11-21T12:00:00Z");

describe("nextEmailChangeAt (D115)", () => {
  it("allows the first change", () => {
    expect(nextEmailChangeAt(null, NOW)).toBeNull();
  });

  it("blocks until 30 days after the last change", () => {
    const last = new Date("2026-11-11T12:00:00Z");
    expect(nextEmailChangeAt(last, NOW)).toEqual(new Date("2026-12-11T12:00:00Z"));
  });

  it("allows exactly at the 30-day mark and after", () => {
    expect(EMAIL_CHANGE_COOLDOWN_DAYS).toBe(30);
    expect(nextEmailChangeAt(new Date("2026-10-22T12:00:00Z"), NOW)).toBeNull();
    expect(nextEmailChangeAt(new Date("2026-01-01T00:00:00Z"), NOW)).toBeNull();
  });

  it("formats dd/mm/aaaa in the Sao Paulo zone", () => {
    expect(formatEmailChangeDate(new Date("2026-12-11T01:00:00Z"))).toBe("10/12/2026");
  });
});
