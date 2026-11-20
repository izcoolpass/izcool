import { describe, expect, it } from "vitest";
import { timeZoneForUf } from "@/shared/domain/time-zone";

describe("timeZoneForUf", () => {
  it("maps the states off Brasília time", () => {
    expect(timeZoneForUf("AM")).toBe("America/Manaus");
    expect(timeZoneForUf("rr")).toBe("America/Boa_Vista");
    expect(timeZoneForUf("RO")).toBe("America/Porto_Velho");
    expect(timeZoneForUf("AC")).toBe("America/Rio_Branco");
    expect(timeZoneForUf("MT")).toBe("America/Cuiaba");
    expect(timeZoneForUf("MS")).toBe("America/Campo_Grande");
  });
  it("falls back to Brasília time", () => {
    expect(timeZoneForUf("SP")).toBe("America/Sao_Paulo");
    expect(timeZoneForUf("")).toBe("America/Sao_Paulo");
    expect(timeZoneForUf(null)).toBe("America/Sao_Paulo");
  });
});
