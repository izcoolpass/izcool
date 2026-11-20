import { describe, expect, it } from "vitest";
import { ageOn, formatDate, formatDateTimeShort, formatHourRange, formatInteger, formatMonthYear, formatPercent, formatTime } from "@/shared/ui/format";

// 2026-09-26T15:32:00Z is 12:32 in São Paulo (UTC-3).
const instant = "2026-09-26T15:32:00Z";

describe("pt-BR formats", () => {
  it("formats in the school's time zone, not the server's", () => {
    expect(formatDate(instant)).toBe("26/09/2026");
    expect(formatTime(instant)).toBe("12:32");
    expect(formatDateTimeShort(instant)).toBe("26/09, 12:32");
    expect(formatDate("2026-09-27T01:00:00Z")).toBe("26/09/2026");
    expect(formatTime(instant, "America/Manaus")).toBe("11:32");
  });
  it("formats month/year, ranges and numbers", () => {
    expect(formatMonthYear(instant)).toBe("set/2026");
    expect(formatHourRange("11:00:00", "15:00")).toBe("11h–15h");
    expect(formatHourRange("11:30", "15:00")).toBe("11h30–15h");
    expect(formatInteger(8120)).toBe("8.120");
    expect(formatPercent(0.884)).toBe("88,4%");
  });
  it("computes age on a date in the zone", () => {
    expect(ageOn("2008-09-27", "2026-09-26T15:00:00Z")).toBe(17);
    expect(ageOn("2008-09-26", "2026-09-26T15:00:00Z")).toBe(18);
  });
});
