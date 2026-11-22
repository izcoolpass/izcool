import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs module without type declarations
import { birthDate, cnpjFrom, DEMO_STORES, planRedemptions, randomCnpj, savingCents, seededRng, slugify, uniqueNames } from "../../../scripts/lib/demo-data.mjs";

type Row = Record<string, string | number | boolean | null>;
type Offer = { title: string; discountType: string; discountValue: number | null; limitRule: string };
type Store = { category: string; phone: string; website: string; instagram: string; description: string; avgTicket: number; weight: number; offers: Offer[]; schools: Record<string, string> };
const catalogue = DEMO_STORES as Store[];

describe("demo names and documents", () => {
  it("produces distinct names and keeps the taken set", () => {
    const taken = new Set<string>(["Ana Silva Souza"]);
    const names: string[] = uniqueNames(80, seededRng(1), taken);
    expect(new Set(names).size).toBe(80);
    expect(names).not.toContain("Ana Silva Souza");
    expect(taken.size).toBe(81);
  });

  it("slugifies accents for e-mail local parts", () => {
    expect(slugify("Letícia Gonçalves Vieira")).toBe("leticia.goncalves.vieira");
  });

  it("builds a valid CNPJ", () => {
    expect(cnpjFrom("112223330001")).toBe("11222333000181");
    for (let i = 0; i < 20; i += 1) expect(randomCnpj(seededRng(i))).toMatch(/^\d{14}$/);
  });

  it("generates plausible birth dates", () => {
    expect(birthDate(seededRng(3))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("saving", () => {
  it("mirrors the counter rules", () => {
    expect(savingCents({ discountType: "percent", discountValue: 10, purchaseCents: 5000, avgTicketCents: 2800 })).toBe(500);
    expect(savingCents({ discountType: "percent", discountValue: 10, purchaseCents: null, avgTicketCents: 2800 })).toBe(280);
    expect(savingCents({ discountType: "fixed", discountValue: 20, purchaseCents: 1500, avgTicketCents: 14000 })).toBe(1500);
    expect(savingCents({ discountType: "gift", discountValue: null, purchaseCents: 5000, avgTicketCents: 2800 })).toBe(0);
  });
});

describe("store catalogue", () => {
  it("has six stores in six distinct categories with valid contact fields", () => {
    expect(catalogue).toHaveLength(6);
    expect(new Set(catalogue.map((s) => s.category)).size).toBe(6);
    for (const s of catalogue) {
      expect(s.phone).toMatch(/^\+[1-9]\d{7,14}$/);
      expect(s.website).toMatch(/^https:\/\/\S{3,200}$/);
      expect(s.instagram).toMatch(/^[A-Za-z0-9._]{1,30}$/);
      expect(s.description.length).toBeLessThanOrEqual(600);
      for (const o of s.offers) {
        expect(o.title.length).toBeGreaterThanOrEqual(3);
        expect(o.title.length).toBeLessThanOrEqual(80);
        if (o.discountType === "percent") expect(o.discountValue).toBeGreaterThanOrEqual(1);
        if (o.discountType === "gift") expect(o.discountValue).toBeNull();
      }
    }
  });
});

function fixture() {
  const stores = catalogue.map((def, i) => ({
    partnerId: `p${i}`, locationId: `l${i}`, staffIds: [`s${i}a`, `s${i}b`], avgTicket: def.avgTicket, weight: def.weight,
    offers: def.offers.flatMap((o, j) =>
      Object.entries(def.schools).filter(([, status]) => status === "active").map(([school]) => ({
        schoolId: school, benefitId: `b${i}-${j}-${school}`, discountType: o.discountType, discountValue: o.discountValue, limitRule: o.limitRule,
      }))),
  }));
  const members = ["centro", "jardins"].flatMap((school) => Array.from({ length: 30 }, (_, k) => ({ id: `${school}-${k}`, schoolId: school, kind: "student", code: `C-${k}`, weight: k < 8 ? 4 : 1 })));
  return { stores, members };
}

describe("planRedemptions", () => {
  const { stores, members } = fixture();
  const rows = planRedemptions({ stores, members, count: 150, rng: seededRng(7), todayDow: 3 }) as Row[];

  it("plans the requested volume inside the 60-day window", () => {
    expect(rows.length).toBeGreaterThanOrEqual(140);
    for (const r of rows) {
      expect(r.days_ago).toBeGreaterThanOrEqual(0);
      expect(r.days_ago).toBeLessThan(60);
      expect(r.minutes).toBeGreaterThanOrEqual(480);
      expect(r.minutes).toBeLessThan(1200);
    }
  });

  it("keeps member, offer and school consistent", () => {
    for (const r of rows) {
      expect(String(r.member_id).startsWith(String(r.school_id))).toBe(true);
      expect(String(r.benefit_id).endsWith(String(r.school_id))).toBe(true);
    }
  });

  it("satisfies the redemption constraints of the schema", () => {
    for (const r of rows) {
      expect((r.status === "denied") === (r.deny_reason !== null)).toBe(true);
      expect((r.status === "cancelled") === (r.cancel_reason !== null)).toBe(true);
      if (r.status === "cancelled") expect(r.days_ago).toBeGreaterThanOrEqual(1);
      expect(r.photo_confirmed).toBe(r.status !== "denied");
      expect(Number(r.saved_amount)).toBeGreaterThanOrEqual(0);
      expect(r.saved_amount).toBe(r.discount_amount);
      if (r.status === "denied") expect(r.value_mode).toBeNull();
      else expect(r.value_mode === "real").toBe(r.purchase_amount !== null);
    }
  });

  it("is mostly approved, with a few denied", () => {
    const count = (s: string) => rows.filter((r) => r.status === s).length;
    expect(count("approved")).toBeGreaterThan(rows.length * 0.8);
    expect(count("denied")).toBeGreaterThan(0);
  });

  it("respects the limit rule of each offer for the same person", () => {
    const seen = new Map<string, number[]>();
    for (const r of rows.filter((x) => x.status !== "denied")) {
      const key = `${r.member_id}|${r.benefit_id}`;
      seen.set(key, [...(seen.get(key) ?? []), r.days_ago as number]);
    }
    const rule = new Map(stores.flatMap((s) => s.offers.map((o) => [o.benefitId, o.limitRule] as const)));
    const gap: Record<string, number> = { once_ever: Infinity, per_month: 31, per_week: 7, per_day: 1 };
    for (const [key, days] of seen) {
      const min = gap[rule.get(key.split("|")[1] as string) as string] ?? 1;
      for (let i = 0; i < days.length; i += 1) for (let j = i + 1; j < days.length; j += 1) expect(Math.abs((days[i] as number) - (days[j] as number))).toBeGreaterThanOrEqual(min);
    }
  });

  it("is deterministic for a given seed", () => {
    const again = () => planRedemptions({ stores, members, count: 50, rng: seededRng(9), todayDow: 1 });
    expect(again()).toEqual(again());
  });
});
