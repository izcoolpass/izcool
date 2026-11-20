import { describe, expect, it } from "vitest";
import { initials } from "@/shared/ui/avatar";
import { isActive } from "@/shared/ui/shell/nav-link";

describe("isActive", () => {
  it("matches the section and its children, not siblings with a shared prefix", () => {
    expect(isActive("/escola/alunos/novo", { href: "/escola/alunos" as never })).toBe(true);
    expect(isActive("/escola/alunos", { href: "/escola/alunos" as never })).toBe(true);
    expect(isActive("/escola/alunosx", { href: "/escola/alunos" as never })).toBe(false);
  });
  it("supports exact matching for section roots", () => {
    expect(isActive("/escola/alunos", { href: "/escola" as never, exact: true })).toBe(false);
    expect(isActive("/escola", { href: "/escola" as never, exact: true })).toBe(true);
  });
});

describe("initials", () => {
  it.each([
    ["Ana Beatriz Souza", "AS"],
    ["  maria  ", "M"],
    ["", ""],
  ])("%j → %j", (name, out) => expect(initials(name)).toBe(out));
});
