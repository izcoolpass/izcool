import { describe, expect, it, vi } from "vitest";
import { createPlan, financeSummary, publicPricing, savePlatformPrices, updatePlan } from "@/modules/billing/application/billing";
import type { BillingActor, BillingDeps, BillingStore, PublicPricing } from "@/modules/billing/application/ports";
import { bulletsOf, dependentsPhrase, parseBullets, priceInputValue, theoreticalRevenue } from "@/modules/billing/domain/pricing";

const admin: BillingActor = { accountId: "00000000-0000-4000-8000-000000000001", requestIp: null, isSuperAdmin: true };
const other: BillingActor = { ...admin, isSuperAdmin: false };

function deps(overrides: Partial<BillingStore> = {}): BillingDeps {
  const store = {
    createPlan: vi.fn(async () => "created"),
    updatePlan: vi.fn(async () => "updated"),
    savePrices: vi.fn(async () => "saved"),
    finance: vi.fn(async () => []),
    publicPricing: vi.fn(async (): Promise<PublicPricing> => ({ show: false, plans: [], dependentPack: null })),
    ...overrides,
  } as unknown as BillingStore;
  return { store };
}

const form = { name: "Essencial", monthlyPrice: "1.290,00", maxMembers: "1.000", description: "", bullets: "Um\n\n Dois ", isPublic: true, sortOrder: "3" };

describe("pricing domain", () => {
  it("splits bullets by line and drops blanks", () => {
    expect(parseBullets("a\r\n\n  b  \n")).toEqual(["a", "b"]);
  });
  it("reads features.bullets leniently", () => {
    expect(bulletsOf({ bullets: ["x", 3, " "] })).toEqual(["x"]);
    expect(bulletsOf({})).toEqual([]);
    expect(bulletsOf(null)).toEqual([]);
  });
  it("sums list price times active schools", () => {
    expect(theoreticalRevenue([{ priceCents: 5000, activeSchools: 2 }, { priceCents: 12000, activeSchools: 0 }])).toBe(10000);
  });
  it("formats price inputs and dependents", () => {
    expect(priceInputValue(129000)).toBe("1.290,00");
    expect(dependentsPhrase(1)).toBe("1 dependente");
    expect(dependentsPhrase(2)).toBe("2 dependentes");
  });
});

describe("plan use cases", () => {
  it("refuses everyone but the super admin", async () => {
    const d = deps();
    for (const run of [
      () => createPlan(d, other, { ...form, id: "novo_plano" }),
      () => updatePlan(d, other, "essencial", form),
      () => savePlatformPrices(d, other, { showPublicPrices: false, dependentPackPrice: "", freeDependents: "2", packSize: "2" }),
      () => financeSummary(d, other),
    ]) {
      const result = await run();
      expect(result.success).toBe(false);
      if (!result.success) expect(result.error.code).toBe("FORBIDDEN");
    }
    expect(d.store.createPlan).not.toHaveBeenCalled();
  });

  it("parses pt-BR numbers into centavos and bullets into a list", async () => {
    const d = deps();
    const result = await createPlan(d, admin, { ...form, id: "novo_plano" });
    expect(result).toEqual({ success: true, data: { id: "novo_plano" } });
    expect(d.store.createPlan).toHaveBeenCalledWith(admin, "novo_plano", {
      name: "Essencial", description: null, monthlyPriceCents: 129000, maxMembers: 1000, bullets: ["Um", "Dois"], isPublic: true, sortOrder: 3,
    });
  });

  it("answers field by field", async () => {
    const result = await createPlan(deps(), admin, { ...form, id: "Bad Id", monthlyPrice: "abc", maxMembers: "0", bullets: Array(9).fill("x").join("\n") });
    expect(result.success).toBe(false);
    if (!result.success) expect(Object.keys(result.error.fields ?? {}).sort()).toEqual(["bullets", "id", "maxMembers", "monthlyPrice"]);
  });

  it("maps a taken id to a conflict on the id field", async () => {
    const result = await createPlan(deps({ createPlan: async () => "exists" }), admin, { ...form, id: "essencial" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe("CONFLICT");
      expect(result.error.fields?.id).toBeDefined();
    }
  });

  it("returns NOT_FOUND for an unknown or malformed plan id", async () => {
    expect((await updatePlan(deps({ updatePlan: async () => "not_found" }), admin, "nope", form)).success).toBe(false);
    const bad = await updatePlan(deps(), admin, "../x", form);
    expect(!bad.success && bad.error.code).toBe("NOT_FOUND");
  });
});

describe("platform prices", () => {
  const valid = { showPublicPrices: true, dependentPackPrice: "49,90", freeDependents: "2", packSize: "2" };
  it("stores the pack price in centavos, blank meaning not set", async () => {
    const d = deps();
    expect((await savePlatformPrices(d, admin, valid)).success).toBe(true);
    expect(d.store.savePrices).toHaveBeenCalledWith(admin, { showPublicPrices: true, dependentPackPriceCents: 4990, freeDependents: 2, packSize: 2 });
    await savePlatformPrices(d, admin, { ...valid, dependentPackPrice: "" });
    expect(d.store.savePrices).toHaveBeenLastCalledWith(admin, expect.objectContaining({ dependentPackPriceCents: null }));
  });
  it("keeps free dependents plus pack within 4 (D07)", async () => {
    const result = await savePlatformPrices(deps(), admin, { ...valid, freeDependents: "3", packSize: "2" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.fields?.packSize).toBeDefined();
  });
});

describe("publicPricing", () => {
  it("passes the store's answer through without any actor", async () => {
    const hidden = await publicPricing(deps());
    expect(hidden).toEqual({ show: false, plans: [], dependentPack: null });
  });
});
