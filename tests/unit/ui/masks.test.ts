import { describe, expect, it } from "vitest";
import { masks } from "@/shared/ui/masks";

describe("input masks", () => {
  it.each([
    ["5", "5"],
    ["5299", "529.9"],
    ["5299822", "529.982.2"],
    ["529982247", "529.982.247"],
    ["5299822472", "529.982.247-2"],
    ["52998224725", "529.982.247-25"],
    ["529.982.247-25999", "529.982.247-25"],
  ])("cpf %j → %j", (input, out) => expect(masks.cpf(input)).toBe(out));

  it("cnpj", () => expect(masks.cnpj("11222333000181")).toBe("11.222.333/0001-81"));

  it.each([
    ["1", "(1"],
    ["119", "(11) 9"],
    ["1191234567", "(11) 9123-4567"],
    ["11912345678", "(11) 91234-5678"],
  ])("phone %j → %j", (input, out) => expect(masks.phone(input)).toBe(out));

  it("cep", () => expect(masks.cep("01310100")).toBe("01310-100"));
  it("brl formats typed centavos", () => {
    expect(masks.brl("123456")).toBe("1.234,56");
    expect(masks.brl("5")).toBe("0,05");
    expect(masks.brl("")).toBe("");
  });
  it("member code uppercases and strips noise", () => expect(masks.memberCode("knn-7f4k2!")).toBe("KNN-7F4K2"));
  it("pin keeps 4 digits", () => expect(masks.pin("12a345")).toBe("1234"));
});
