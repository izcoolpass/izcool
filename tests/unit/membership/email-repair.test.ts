import { describe, expect, it } from "vitest";
import { repairEmail } from "@/modules/membership/domain/email-repair";

describe("repairEmail", () => {
  it("restores the dot Excel swallowed before the TLD", () => {
    expect(repairEmail("cristinaadriane@gmailcom")).toEqual({ email: "cristinaadriane@gmail.com", repaired: true });
    expect(repairEmail("x@hotmailcom")).toEqual({ email: "x@hotmail.com", repaired: true });
    expect(repairEmail("x@outlookcom")).toEqual({ email: "x@outlook.com", repaired: true });
    expect(repairEmail("x@yahoocom.br")).toEqual({ email: "x@yahoo.com.br", repaired: true });
    expect(repairEmail("x@friatocom.br")).toEqual({ email: "x@friato.com.br", repaired: true });
  });

  it("fixes well-known provider typos, including a glued one", () => {
    expect(repairEmail("x@gmaicom")).toEqual({ email: "x@gmail.com", repaired: true });
    expect(repairEmail("x@hotmsilcom")).toEqual({ email: "x@hotmail.com", repaired: true });
    expect(repairEmail("x@gmial.com")).toEqual({ email: "x@gmail.com", repaired: true });
    expect(repairEmail("x@icloudcom.br")).toEqual({ email: "x@icloud.com", repaired: true });
    expect(repairEmail("x@icloud.com.br")).toEqual({ email: "x@icloud.com", repaired: true });
    expect(repairEmail("x@outlok.com")).toEqual({ email: "x@outlook.com", repaired: true });
  });

  it("trims and lowercases without calling that a repair; valid domains are untouched", () => {
    expect(repairEmail("  Ana@Gmail.COM ")).toEqual({ email: "ana@gmail.com", repaired: false });
    expect(repairEmail("a@uol.com.br")).toEqual({ email: "a@uol.com.br", repaired: false });
    expect(repairEmail("a@escola.edu.br")).toEqual({ email: "a@escola.edu.br", repaired: false });
  });

  it("returns null when it is still not an e-mail", () => {
    for (const bad of ["", "semarroba", "@gmail.com", "x@", "x@gmail", "x y@gmail.com", "x@@gmail.com"]) expect(repairEmail(bad), bad).toBeNull();
  });
});
