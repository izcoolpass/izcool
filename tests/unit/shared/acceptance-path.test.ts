import { describe, expect, it } from "vitest";
import { acceptanceReturnPath, acceptanceUrl } from "@/shared/kernel/acceptance-path";

describe("acceptanceReturnPath", () => {
  it("keeps a same-origin path with its query", () => {
    expect(acceptanceReturnPath("/escola/alunos?pagina=2")).toBe("/escola/alunos?pagina=2");
  });
  it("refuses open redirects, absolute URLs and control characters", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "escola", "/a\nb", "", null, undefined]) {
      expect(acceptanceReturnPath(bad)).toBeNull();
    }
  });
  it("refuses the acceptance screen itself", () => {
    expect(acceptanceReturnPath("/aceite")).toBeNull();
    expect(acceptanceReturnPath("/aceite?next=/escola")).toBeNull();
    expect(acceptanceReturnPath("/aceites")).toBe("/aceites");
  });
});

describe("acceptanceUrl", () => {
  it("encodes the page the person asked for", () => {
    expect(acceptanceUrl("/escola/alunos?x=1")).toBe("/aceite?next=%2Fescola%2Falunos%3Fx%3D1");
  });
  it("falls back to the bare screen", () => {
    expect(acceptanceUrl(null)).toBe("/aceite");
    expect(acceptanceUrl("/aceite")).toBe("/aceite");
  });
});
