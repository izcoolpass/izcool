import { describe, expect, it } from "vitest";
import { formatAddress } from "@/shared/domain/address";

describe("formatAddress", () => {
  const full = { street: "Rua das Flores", number: "30", complement: "Sala 2", neighborhood: "Centro", city: "Pires do Rio", state: "GO" };

  it("writes street, number, complement, neighborhood, city and UF on one line", () => {
    expect(formatAddress(full)).toBe("Rua das Flores, 30 - Sala 2 — Centro, Pires do Rio/GO");
  });

  it("leaves out what is missing instead of printing blanks", () => {
    expect(formatAddress({ ...full, complement: null })).toBe("Rua das Flores, 30 — Centro, Pires do Rio/GO");
    expect(formatAddress({ ...full, complement: "" })).toBe("Rua das Flores, 30 — Centro, Pires do Rio/GO");
    expect(formatAddress({ ...full, neighborhood: null })).toBe("Rua das Flores, 30 - Sala 2 — Pires do Rio/GO");
    expect(formatAddress({ street: "Av. Paulista, 100", city: "São Paulo", state: "SP" })).toBe("Av. Paulista, 100 — São Paulo/SP");
  });

  it("keeps S/N as written", () => {
    expect(formatAddress({ ...full, number: "S/N", complement: undefined })).toBe("Rua das Flores, S/N — Centro, Pires do Rio/GO");
  });
});
