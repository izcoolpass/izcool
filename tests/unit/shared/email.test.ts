import { describe, expect, it } from "vitest";
import { canonicalEmail } from "@/shared/domain/email";

describe("canonicalEmail (D114)", () => {
  it("drops dots in the Gmail local part", () => {
    expect(canonicalEmail("pedagogico.x@gmail.com")).toBe("pedagogicox@gmail.com");
  });
  it("drops +tag in the Gmail local part", () => {
    expect(canonicalEmail("ab+escola@gmail.com")).toBe("ab@gmail.com");
    expect(canonicalEmail("a.b+x+y@gmail.com")).toBe("ab@gmail.com");
  });
  it("maps googlemail.com to gmail.com", () => {
    expect(canonicalEmail("a.b+x@googlemail.com")).toBe("ab@gmail.com");
  });
  it("lowercases and trims", () => {
    expect(canonicalEmail("  Pedagogico.X@GMAIL.com ")).toBe("pedagogicox@gmail.com");
    expect(canonicalEmail("  Maria@Escola.COM ")).toBe("maria@escola.com");
  });
  it("leaves other domains exact (dots and + preserved)", () => {
    expect(canonicalEmail("a.b+x@escola.com.br")).toBe("a.b+x@escola.com.br");
    expect(canonicalEmail("a.b@notgmail.com")).toBe("a.b@notgmail.com");
    expect(canonicalEmail("a.b@gmail.com.br")).toBe("a.b@gmail.com.br");
  });
  it("keeps an address whose Gmail local part would become empty", () => {
    expect(canonicalEmail("+tag@gmail.com")).toBe("+tag@gmail.com");
  });
});
