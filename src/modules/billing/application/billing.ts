import { fail, failFromZod, ok, type Result } from "@/shared/kernel/result";
import type { BillingActor, BillingDeps, FinanceRow, PlanRecord, PlanWrite, PlatformPrices, PublicPricing } from "./ports";
import { createPlanSchema, planIdSchema, planWriteSchema, pricesSchema, type PlanWriteInput } from "./schemas";

/**
 * D132: plans and platform prices, configuration only (no charging). Every use case here is super admin only;
 * the writes re-check it inside their transaction and write the audit row there.
 */

const toWrite = (v: PlanWriteInput): PlanWrite => ({
  name: v.name,
  description: v.description,
  monthlyPriceCents: v.monthlyPrice,
  maxMembers: v.maxMembers,
  bullets: v.bullets,
  isPublic: v.isPublic,
  sortOrder: v.sortOrder,
});

export async function listPlans(deps: BillingDeps, actor: BillingActor): Promise<Result<PlanRecord[]>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  return ok(await deps.store.plans());
}

export async function getPlan(deps: BillingDeps, actor: BillingActor, rawId: unknown): Promise<Result<PlanRecord>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const id = planIdSchema.safeParse(rawId);
  if (!id.success) return fail("NOT_FOUND");
  const plan = await deps.store.plan(id.data);
  return plan ? ok(plan) : fail("NOT_FOUND");
}

export async function createPlan(deps: BillingDeps, actor: BillingActor, raw: unknown): Promise<Result<{ id: string }>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = createPlanSchema.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.createPlan(actor, parsed.data.id, toWrite(parsed.data));
  if (outcome === "forbidden") return fail("FORBIDDEN");
  if (outcome === "exists") return fail("CONFLICT", { fields: { id: ["Já existe um plano com este identificador."] } });
  return ok({ id: parsed.data.id });
}

/** `rawId` comes from the route; the id is never part of the editable fields. */
export async function updatePlan(deps: BillingDeps, actor: BillingActor, rawId: unknown, raw: unknown): Promise<Result<null>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const id = planIdSchema.safeParse(rawId);
  if (!id.success) return fail("NOT_FOUND");
  const parsed = planWriteSchema.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const outcome = await deps.store.updatePlan(actor, id.data, toWrite(parsed.data));
  if (outcome === "forbidden") return fail("FORBIDDEN");
  if (outcome === "not_found") return fail("NOT_FOUND");
  return ok(null);
}

export async function platformPrices(deps: BillingDeps, actor: BillingActor): Promise<Result<PlatformPrices>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  return ok(await deps.store.prices());
}

export async function savePlatformPrices(deps: BillingDeps, actor: BillingActor, raw: unknown): Promise<Result<null>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const parsed = pricesSchema.safeParse(raw);
  if (!parsed.success) return failFromZod(parsed.error);
  const v = parsed.data;
  const outcome = await deps.store.savePrices(actor, {
    showPublicPrices: v.showPublicPrices,
    dependentPackPriceCents: v.dependentPackPrice,
    freeDependents: v.freeDependents,
    packSize: v.packSize,
  });
  return outcome === "saved" ? ok(null) : fail("FORBIDDEN");
}

/** Per plan: schools, active members and the list price. One aggregate query. */
export async function financeSummary(deps: BillingDeps, actor: BillingActor): Promise<Result<FinanceRow[]>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  return ok(await deps.store.finance());
}

/**
 * For the marketing site, no session: public fields only. Prices stay hidden (D124) until the super admin
 * turns the switch on. The adapter hides the section (instead of throwing) when the read fails.
 */
export function publicPricing(deps: BillingDeps): Promise<PublicPricing> {
  return deps.store.publicPricing();
}
