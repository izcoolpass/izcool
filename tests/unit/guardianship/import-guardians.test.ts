import { describe, expect, it } from "vitest";
import { guardianCounts, joinFirstNames, maskedGuardiansByLine, planGuardians, type GuardianFacts, type GuardianTarget } from "@/modules/guardianship/domain/import-guardians";

const TODAY = "2026-09-29";
const MINOR = "2014-03-10";
const ADULT = "2008-03-10";

const facts = (over: Partial<GuardianFacts> = {}): GuardianFacts => ({ today: TODAY, liveLinks: new Map(), memberAccounts: new Map(), accounts: new Map(), ...over });
const draft = (email: string, slot: 1 | 2 = 1, name = "Carla Souza") => ({ slot, name, email, relationship: "mother" as const });
const target = (line: number, over: Partial<GuardianTarget> = {}): GuardianTarget => ({
  key: `k${line}`, line, studentName: `Aluno Numero${line}`, memberId: null, birthDate: MINOR, ownEmail: null, drafts: [draft("carla@exemplo.com")], ...over,
});

describe("planGuardians (D135)", () => {
  it("siblings with the same guardian e-mail share ONE new account: two links, one invite, no warning", () => {
    const plan = planGuardians([target(2), target(3)], facts(), { demo: false });
    expect(plan.links.map((l) => [l.line, l.accountKey])).toEqual([[2, "carla@exemplo.com"], [3, "carla@exemplo.com"]]);
    expect(plan.accounts).toEqual([{ key: "carla@exemplo.com", email: "carla@exemplo.com", name: "Carla Souza", accountId: null, mode: "invite" }]);
    expect(plan.warnings).toEqual([]);
    expect(guardianCounts(plan)).toEqual({ links: 2, toExisting: 0, toInvite: 1 });
  });

  it("matches existing accounts by the canonical e-mail (D114): an active one is linked at once, an invited one gets an invite again", () => {
    const accounts = new Map([["carla@gmail.com", { accountId: "acc-1", status: "active" as const }], ["paulo@exemplo.com", { accountId: "acc-2", status: "invited" as const }]]);
    const plan = planGuardians([target(2, { drafts: [draft("Car.la+x@gmail.com".replace("Car.la", "carla")), draft("paulo@exemplo.com", 2, "Paulo Silva")] })], facts({ accounts }), { demo: false });
    expect(plan.accounts.map((a) => [a.key, a.accountId, a.mode])).toEqual([["carla@gmail.com", "acc-1", "activate"], ["paulo@exemplo.com", "acc-2", "invite"]]);
    expect(guardianCounts(plan)).toEqual({ links: 2, toExisting: 1, toInvite: 1 });
  });

  it("skips with a warning, never failing the row: adult, own e-mail, own account, suspended account, demo", () => {
    const accounts = new Map([["susp@exemplo.com", { accountId: "acc-s", status: "suspended" as const }], ["self@exemplo.com", { accountId: "acc-self", status: "active" as const }]]);
    const plan = planGuardians(
      [
        target(2, { birthDate: ADULT }),
        target(3, { ownEmail: "CARLA@exemplo.com" }),
        target(4, { memberId: "m4", drafts: [draft("self@exemplo.com")] }),
        target(5, { drafts: [draft("susp@exemplo.com")] }),
      ],
      facts({ accounts, memberAccounts: new Map([["m4", "acc-self"]]) }),
      { demo: false },
    );
    expect(plan.links).toEqual([]);
    expect(plan.warnings.map((w) => [w.line, w.message])).toEqual([
      [2, expect.stringContaining("18 anos")],
      [3, expect.stringContaining("próprio aluno")],
      [4, expect.stringContaining("próprio aluno")],
      [5, expect.stringContaining("suspensa")],
    ]);
    const demo = planGuardians([target(2, { drafts: [draft("real@gmail.com"), draft("a@demo.izcool.com.br", 2)] })], facts(), { demo: true });
    expect(demo.links.map((l) => l.email)).toEqual(["a@demo.izcool.com.br"]);
    expect(demo.warnings).toHaveLength(1);
  });

  it("an existing live link to the same account is unchanged, silently; the limit of two counts existing links", () => {
    const accounts = new Map([["carla@exemplo.com", { accountId: "acc-1", status: "active" as const }]]);
    const same = planGuardians([target(2, { memberId: "m2" })], facts({ accounts, liveLinks: new Map([["m2", ["acc-1"]]]) }), { demo: false });
    expect(same).toEqual({ links: [], accounts: [], warnings: [] });

    const full = planGuardians([target(3, { memberId: "m3" })], facts({ liveLinks: new Map([["m3", ["x", "y"]]]) }), { demo: false });
    expect(full.links).toEqual([]);
    expect(full.warnings).toEqual([{ line: 3, name: "Aluno Numero3", message: expect.stringContaining("já tem 2 responsáveis") }]);

    const one = planGuardians([target(4, { memberId: "m4", drafts: [draft("a@exemplo.com"), draft("b@exemplo.com", 2), draft("c@exemplo.com", 2)] })], facts({ liveLinks: new Map([["m4", ["x"]]]) }), { demo: false });
    expect(one.links.map((l) => l.email)).toEqual(["a@exemplo.com"]);
    expect(one.warnings).toHaveLength(2);
  });

  it("the same address twice on a line keeps one link; an unknown ward date cut-off uses the school day", () => {
    const plan = planGuardians([target(2, { drafts: [draft("a@exemplo.com"), draft("A@exemplo.com", 2)] })], facts(), { demo: false });
    expect(plan.links).toHaveLength(1);
    expect(planGuardians([target(2, { birthDate: "2008-09-29" })], facts(), { demo: false }).links).toEqual([]);
    expect(planGuardians([target(2, { birthDate: "2008-09-30" })], facts(), { demo: false }).links).toHaveLength(1);
  });

  it("masks guardian addresses per line and lists children by first name for one notice", () => {
    const plan = planGuardians([target(2), target(3)], facts(), { demo: false });
    expect(maskedGuardiansByLine(plan).get(2)).toEqual(["ca***@exemplo.com"]);
    expect(JSON.stringify([...maskedGuardiansByLine(plan)])).not.toContain("carla@");
    expect(joinFirstNames(["Ana"])).toBe("Ana");
    expect(joinFirstNames(["Ana", "Bia"])).toBe("Ana e Bia");
    expect(joinFirstNames(["Ana", "Bia", "Caio"])).toBe("Ana, Bia e Caio");
    expect(joinFirstNames(["Ana", "Ana"])).toBe("Ana");
    expect(joinFirstNames(["A", "B", "C", "D", "E", "F"])).toBe("A, B, C, D e mais 2");
  });
});
