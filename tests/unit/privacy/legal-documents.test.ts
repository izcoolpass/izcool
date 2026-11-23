import { describe, expect, it } from "vitest";
import { LEGAL_DOCUMENTS, legalBody } from "@/modules/privacy";

describe("legal documents (D42, D125)", () => {
  it("writes the platform name as 'Izcool pass' in prose", () => {
    for (const type of Object.keys(LEGAL_DOCUMENTS) as (keyof typeof LEGAL_DOCUMENTS)[]) {
      expect(legalBody(type)).not.toContain("izcool pass");
    }
    expect(legalBody("termos_uso")).toContain("Izcool pass");
  });

  it("pins the terms version that goes with the current text", () => {
    expect(LEGAL_DOCUMENTS.termos_uso.version).toBe("2026-11-22");
    expect(LEGAL_DOCUMENTS.privacidade.version).toBe("2026-09-28");
  });
});
