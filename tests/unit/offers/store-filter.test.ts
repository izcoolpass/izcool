import { describe, expect, it } from "vitest";
import { filterStoreBenefits, parseStoreOfferFilters, type FilterableOffer } from "@/modules/offers/domain/store-filter";

const offer = (title: string, status: FilterableOffer["status"], approval: FilterableOffer["approval"], partnershipId = "p1"): FilterableOffer => ({ title, status, approval, partnershipId });
const all = [
  offer("Café grátis", "active", "approved"),
  offer("Combo pizza", "paused", "approved", "p2"),
  offer("Corte 20%", "active", "pending"),
  offer("Lanche", "active", "rejected", "p2"),
  offer("Antiga", "archived", "approved"),
];
const titles = (rows: FilterableOffer[]) => rows.map((o) => o.title);
const f = (patch: Partial<ReturnType<typeof parseStoreOfferFilters>>) => ({ ...parseStoreOfferFilters({}), ...patch });

describe("parseStoreOfferFilters", () => {
  it("ignores unknown statuses and trims the search", () => {
    expect(parseStoreOfferFilters({ status: "x", q: "  pizza ", escola: "p1" })).toEqual({ q: "pizza", status: "", school: "p1" });
    expect(parseStoreOfferFilters({ status: ["pausadas", "ativas"] }).status).toBe("pausadas");
  });
  it("caps lengths, takes the first value and defaults a missing param", () => {
    expect(parseStoreOfferFilters({ q: "x".repeat(200), escola: "y".repeat(100) })).toEqual({ q: "x".repeat(80), status: "", school: "y".repeat(64) });
    expect(parseStoreOfferFilters({ q: [" a ", "b"] }).q).toBe("a");
    expect(parseStoreOfferFilters({})).toEqual({ q: "", status: "", school: "" });
  });
});

describe("filterStoreBenefits", () => {
  it("filters by status", () => {
    expect(titles(filterStoreBenefits(all, f({ status: "ativas" })))).toEqual(["Café grátis"]);
    expect(titles(filterStoreBenefits(all, f({ status: "pausadas" })))).toEqual(["Combo pizza"]);
    expect(titles(filterStoreBenefits(all, f({ status: "aguardando" })))).toEqual(["Corte 20%"]);
    expect(titles(filterStoreBenefits(all, f({ status: "recusadas" })))).toEqual(["Lanche"]);
    expect(titles(filterStoreBenefits(all, f({ status: "arquivadas" })))).toEqual(["Antiga"]);
  });
  it("filters by school and title, ignoring accents", () => {
    expect(titles(filterStoreBenefits(all, f({ school: "p2" })))).toEqual(["Combo pizza", "Lanche"]);
    expect(titles(filterStoreBenefits(all, f({ q: "CAFE" })))).toEqual(["Café grátis"]);
  });
  it("combines filters and keeps everything without any", () => {
    expect(filterStoreBenefits(all, f({}))).toHaveLength(5);
    expect(filterStoreBenefits(all, f({ school: "p2", status: "ativas" }))).toHaveLength(0);
  });
});
