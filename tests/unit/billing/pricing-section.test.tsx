import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PublicPricing } from "@/modules/billing/application/ports";
import { PricingSection } from "@/modules/billing/ui/pricing-section";

const pricing: PublicPricing = {
  show: true,
  plans: [{ id: "essencial", name: "Essencial", description: "Para começar", monthlyPriceCents: 129000, maxMembers: 1000, bullets: ["Carteirinha digital"] }],
  dependentPack: { freeDependents: 2, packSize: 2, priceCents: 4990 },
};

describe("PricingSection", () => {
  it("renders nothing while prices are off or there is no plan", () => {
    expect(renderToStaticMarkup(<PricingSection pricing={{ show: false, plans: [], dependentPack: null }} />)).toBe("");
    expect(renderToStaticMarkup(<PricingSection pricing={{ ...pricing, plans: [] }} />)).toBe("");
  });
  it("shows price, limit, bullets, the pack and the contact link", () => {
    const html = renderToStaticMarkup(<PricingSection pricing={pricing} href="/site/contato" />);
    expect(html).toContain("Essencial");
    expect(html).toMatch(/R\$\s1\.290,00/);
    expect(html).toContain("/mês");
    expect(html).toContain("Até 1.000 membros ativos");
    expect(html).toContain("Carteirinha digital");
    expect(html).toContain('href="/site/contato"');
    expect(html).toContain("2 dependentes");
    expect(html).toMatch(/R\$\s49,90\/mês/);
  });
});
