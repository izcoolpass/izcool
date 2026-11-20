import { describe, expect, it } from "vitest";
import { filterLocations, parseLocationSearch } from "@/modules/partners/domain/location-filter";
import { groupOpeningHours, openStatusAt } from "@/modules/partners/domain/hours";

const week = (h: [string, string]) => [h];

describe("groupOpeningHours", () => {
  it("groups consecutive days with the same hours", () => {
    const hours = { mon: week(["08:00", "18:00"]), tue: week(["08:00", "18:00"]), wed: week(["08:00", "18:00"]), thu: week(["08:00", "18:00"]), fri: week(["08:00", "18:00"]), sat: week(["08:00", "12:00"]) };
    expect(groupOpeningHours(hours)).toEqual([
      { days: "Seg–Sex", hours: "08:00–18:00", closed: false },
      { days: "Sáb", hours: "08:00–12:00", closed: false },
      { days: "Dom", hours: "fechado", closed: true },
    ]);
  });

  it("does not merge equal hours separated by a different day", () => {
    const groups = groupOpeningHours({ mon: week(["09:00", "17:00"]), wed: week(["09:00", "17:00"]) });
    expect(groups.map((g) => g.days)).toEqual(["Seg", "Ter", "Qua", "Qui–Dom"]);
  });

  it("reads a week with no hours as closed every day", () => {
    expect(groupOpeningHours({})).toEqual([{ days: "Seg–Dom", hours: "fechado", closed: true }]);
  });
});

describe("openStatusAt", () => {
  const hours = { mon: week(["08:00", "18:00"]) };
  it("is open inside the interval, in the given zone", () => {
    // Monday 2026-11-16 12:00 in São Paulo (UTC-3) is 15:00Z.
    expect(openStatusAt(hours, "America/Sao_Paulo", new Date("2026-11-16T15:00:00Z"))).toEqual({ state: "open", until: "18:00" });
  });
  it("is closed outside the interval and on other days", () => {
    expect(openStatusAt(hours, "America/Sao_Paulo", new Date("2026-11-16T22:00:00Z"))).toEqual({ state: "closed" });
    expect(openStatusAt(hours, "America/Sao_Paulo", new Date("2026-11-17T15:00:00Z"))).toEqual({ state: "closed" });
  });
  it("is unknown without hours", () => {
    expect(openStatusAt({}, "America/Sao_Paulo", new Date())).toBeNull();
  });
});

describe("filterLocations", () => {
  const rows = [
    { label: "Unidade Centro", address: "Rua das Flores", neighborhood: "Centro", city: "São Paulo" },
    { label: "Loja Norte", address: "Av. Brasil", neighborhood: null, city: "Campinas" },
  ];
  it("matches name, street, bairro and city without accents or case", () => {
    expect(filterLocations(rows, "sao paulo")).toHaveLength(1);
    expect(filterLocations(rows, "FLORES")).toHaveLength(1);
    expect(filterLocations(rows, "norte")[0]?.city).toBe("Campinas");
  });
  it("returns everything for an empty search", () => {
    expect(filterLocations(rows, "  ")).toHaveLength(2);
  });
});

describe("parseLocationSearch", () => {
  it("trims, caps at 80 and takes the first value", () => {
    expect(parseLocationSearch({ q: "  centro " })).toBe("centro");
    expect(parseLocationSearch({ q: "z".repeat(120) })).toHaveLength(80);
    expect(parseLocationSearch({ q: ["a", "b"] })).toBe("a");
    expect(parseLocationSearch({})).toBe("");
  });
});
