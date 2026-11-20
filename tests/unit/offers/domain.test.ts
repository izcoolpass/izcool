import { describe, expect, it } from "vitest";
import { benefitInput, forcedLimit, localMinutes } from "@/modules/offers/domain/benefit";
import { dateTimeLabel, discountLabel, limitLabel, offerTiming, scheduleLabel } from "@/modules/offers/domain/describe";
import { refusalOf } from "@/modules/offers/infrastructure/pg-errors";

const form = (extra: Record<string, string> = {}) => ({
  partnershipId: "", title: "  20%   no cardápio ", description: "", terms: "", offerType: "permanente", discountType: "percent", discountValue: "20", audience: "todos",
  limitRule: "per_day", limitQty: "1", limitScope: "member", cooldownHours: "", weekdays: "0,1,2,3,4,5,6", validFromTime: "", validToTime: "", startsAt: "", endsAt: "", maxRedemptions: "",
  ...extra,
});
const fields = (extra: Record<string, string>) => {
  const parsed = benefitInput.safeParse(form(extra));
  return parsed.success ? null : Object.keys(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), true]))).sort();
};

describe("offer input (US7.1)", () => {
  it("normalizes a valid permanent offer", () => {
    const parsed = benefitInput.parse(form({ discountValue: "12,5", validFromTime: "11:00", validToTime: "15:00", weekdays: "5,1,3,1" }));
    expect(parsed).toMatchObject({
      title: "20% no cardápio", offerType: "permanente", discountType: "percent", discountValue: "12.50", limitRule: "per_day", limitQty: 1,
      validWeekdays: [1, 3, 5], validFromTime: "11:00", validToTime: "15:00", startsAtLocal: null, maxRedemptions: null, partnershipId: null,
    });
  });

  it("reads reais for a fixed discount and nothing for a gift or combo", () => {
    expect(benefitInput.parse(form({ discountType: "fixed", discountValue: "R$ 1.234,50" })).discountValue).toBe("1234.50");
    expect(benefitInput.parse(form({ discountType: "gift", discountValue: "999" })).discountValue).toBeNull();
    expect(fields({ discountType: "percent", discountValue: "0" })).toEqual(["discountValue"]);
    expect(fields({ discountType: "percent", discountValue: "101" })).toEqual(["discountValue"]);
    expect(fields({ discountType: "fixed", discountValue: "0" })).toEqual(["discountValue"]);
    expect(fields({ discountType: "fixed", discountValue: "100.000,01" })).toEqual(["discountValue"]);
    expect(fields({ discountType: "percent", discountValue: "" })).toEqual(["discountValue"]);
  });

  it("a birthday or first-visit offer carries its fixed limit whatever the form sent", () => {
    expect(forcedLimit("permanente")).toBeNull();
    expect(benefitInput.parse(form({ offerType: "aniversario", limitRule: "per_day", limitQty: "9", limitScope: "family" }))).toMatchObject({ limitRule: "per_year", limitQty: 1, limitScope: "member" });
    expect(benefitInput.parse(form({ offerType: "primeira_visita", limitRule: "", limitScope: "", limitQty: "" }))).toMatchObject({ limitRule: "once_ever", limitQty: 1, limitScope: "member" });
  });

  it("the other types need their own limit, and a cooldown or a pool needs its number", () => {
    expect(fields({ limitRule: "", limitScope: "" })).toEqual(["limitRule", "limitScope"]);
    expect(fields({ limitRule: "cooldown", cooldownHours: "" })).toEqual(["cooldownHours"]);
    expect(fields({ limitRule: "cooldown", cooldownHours: "9000" })).toEqual(["cooldownHours"]);
    expect(benefitInput.parse(form({ limitRule: "cooldown", cooldownHours: "24" })).cooldownHours).toBe(24);
    expect(fields({ limitRule: "total_pool", maxRedemptions: "" })).toEqual(["maxRedemptions"]);
    expect(benefitInput.parse(form({ limitRule: "total_pool", maxRedemptions: "50" })).maxRedemptions).toBe(50);
    expect(fields({ limitQty: "0" })).toEqual(["limitQty"]);
    expect(fields({ limitQty: "1000" })).toEqual(["limitQty"]);
    expect(benefitInput.parse(form({ limitRule: "unlimited", limitQty: "abc" })).limitQty).toBe(1);
  });

  it("a flash offer needs both ends, ends after it starts and lasts at most 14 days", () => {
    expect(fields({ offerType: "relampago" })).toEqual(["endsAt", "startsAt"]);
    expect(benefitInput.parse(form({ offerType: "relampago", startsAt: "2030-06-10T09:00", endsAt: "2030-06-24T09:00" })).endsAtLocal).toBe("2030-06-24T09:00");
    expect(fields({ offerType: "relampago", startsAt: "2030-06-10T09:00", endsAt: "2030-06-24T09:01" })).toEqual(["endsAt"]);
    expect(fields({ offerType: "relampago", startsAt: "2030-06-10T09:00", endsAt: "2030-06-10T09:00" })).toEqual(["endsAt"]);
    expect(fields({ startsAt: "2030-02-31T09:00" })).toEqual(["startsAt"]);
    expect(fields({ endsAt: "amanhã" })).toEqual(["endsAt"]);
    expect(localMinutes("2030-06-10T09:00")).toBe(localMinutes("2030-06-10T08:00")! + 60);
  });

  it("weekdays and the time window are checked", () => {
    expect(fields({ weekdays: "" })).toEqual(["weekdays"]);
    expect(fields({ weekdays: "1,9" })).toEqual(["weekdays"]);
    expect(fields({ validFromTime: "11:00", validToTime: "" })).toEqual(["validFromTime"]);
    expect(fields({ validFromTime: "15:00", validToTime: "11:00" })).toEqual(["validToTime"]);
    expect(fields({ validFromTime: "25:00", validToTime: "26:00" })).toEqual(["validFromTime"]);
  });

  it("titles are one clean line and unknown types are refused", () => {
    expect(fields({ title: "ab" })).toEqual(["title"]);
    expect(fields({ title: "x".repeat(81) })).toEqual(["title"]);
    expect(fields({ offerType: "evento" })).toEqual(["offerType"]);
    expect(benefitInput.parse(form({ title: "Café‮​ com bolo" })).title).toBe("Café com bolo");
    expect(fields({ description: "x".repeat(601) })).toEqual(["description"]);
    expect(fields({ terms: "x".repeat(1001) })).toEqual(["terms"]);
  });
});

describe("how an offer reads", () => {
  it("discounts", () => {
    expect(discountLabel("percent", "20.00")).toBe("20% de desconto");
    expect(discountLabel("percent", "12.50")).toBe("12,5% de desconto");
    expect(discountLabel("fixed", "10.00")).toMatch(/^R\$\s10,00 de desconto$/);
    expect(discountLabel("gift", null)).toBe("Brinde");
    expect(discountLabel("combo", null)).toBe("Combo especial");
  });

  it("limits", () => {
    expect(limitLabel("per_day", 1, "member", null, null)).toBe("1 uso por dia por pessoa");
    expect(limitLabel("per_month", 3, "family", null, null)).toBe("3 usos por mês por família");
    expect(limitLabel("once_ever", 1, "member", null, null)).toBe("Uso único por pessoa");
    expect(limitLabel("cooldown", 1, "member", 24, null)).toBe("1 uso a cada 24 horas por pessoa");
    expect(limitLabel("total_pool", 1, "member", null, 1500)).toBe("Enquanto durarem os 1.500 usos");
    expect(limitLabel("unlimited", 1, "member", null, null)).toBe("Sem limite de uso");
  });

  it("schedules", () => {
    expect(scheduleLabel([0, 1, 2, 3, 4, 5, 6], null, null)).toBe("Todos os dias");
    expect(scheduleLabel([1, 2, 3, 4, 5], "11:00", "15:30")).toBe("Seg a Sex, das 11h às 15h30");
    expect(scheduleLabel([1, 3, 5], null, null)).toBe("Seg, Qua e Sex");
    expect(scheduleLabel([6], "10:00", "12:00")).toBe("Sáb, das 10h às 12h");
    expect(scheduleLabel([0, 6], null, null)).toBe("Dom e Sáb");
  });

  it("dates are shown in the school's zone, with the year only when it is not the current one", () => {
    const now = new Date("2030-06-01T12:00:00Z");
    expect(dateTimeLabel("2030-06-10T12:00:00Z", "America/Sao_Paulo", now)).toBe("10/06, 9h");
    expect(dateTimeLabel("2031-01-02T02:30:00Z", "America/Sao_Paulo", now)).toBe("01/01/2031, 23h30");
  });

  it("timing", () => {
    const now = new Date("2030-06-10T12:00:00Z");
    expect(offerTiming(null, null, now)).toBe("live");
    expect(offerTiming("2030-06-11T00:00:00Z", "2030-06-12T00:00:00Z", now)).toBe("scheduled");
    expect(offerTiming("2030-06-01T00:00:00Z", "2030-06-10T11:59:59Z", now)).toBe("ended");
    expect(offerTiming("2030-06-01T00:00:00Z", "2030-06-12T00:00:00Z", now)).toBe("live");
  });
});

describe("database refusals", () => {
  it("maps the trigger hints, with the cap when there is one, and ignores everything else", () => {
    expect(refusalOf({ code: "P0001", hint: "monthly_promo_cap", message: "monthly promotion cap reached (4)" })).toEqual({ refused: "monthly_cap", cap: 4 });
    expect(refusalOf({ cause: { code: "P0001", hint: "flash_too_long" } })).toEqual({ refused: "flash_too_long" });
    expect(refusalOf({ code: "P0001", hint: "offer_type_fixed" })).toEqual({ refused: "offer_type_fixed" });
    expect(refusalOf({ code: "P0001", hint: "constructor" })).toBeNull();
    expect(refusalOf({ code: "42501", hint: "flash_too_long" })).toBeNull();
    expect(refusalOf(new Error("boom"))).toBeNull();
  });
});
