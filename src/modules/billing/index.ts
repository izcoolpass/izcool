// Domain
export { BULLET_LENGTH, BULLET_MAX, bulletsToText, DEPENDENTS_MAX, dependentsPhrase, parseBullets, priceInputValue, theoreticalRevenue } from "./domain/pricing";

// Use cases (called by thin Server Action adapters and pages in src/app with `billingDeps()` / `billingActor()`)
export { createPlan, financeSummary, getPlan, listPlans, platformPrices, publicPricing, savePlatformPrices, updatePlan } from "./application/billing";
export type { BillingActor, BillingDeps, FinanceRow, PlanRecord, PlanWrite, PlatformPrices, PublicPricing } from "./application/ports";

// Infrastructure
export { billingActor, billingDeps } from "./infrastructure/wiring";

// UI
export { PlanForm, type PlanFormDefaults } from "./ui/plan-form";
export { PricesForm, type PricesFormDefaults } from "./ui/prices-form";
export { PricingSection, type PricingSectionProps } from "./ui/pricing-section";
