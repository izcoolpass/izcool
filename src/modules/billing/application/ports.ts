/** Who is acting. `isSuperAdmin` is decided by the adapter from the verified session, never from input. */
export interface BillingActor {
  accountId: string;
  requestIp: string | null;
  isSuperAdmin: boolean;
}

export interface PlanRecord {
  id: string;
  name: string;
  description: string | null;
  monthlyPriceCents: number;
  maxMembers: number;
  bullets: string[];
  isPublic: boolean;
  sortOrder: number;
  /** Schools that reference this plan (any status). */
  schools: number;
}

/** The writable part of a plan (the id is immutable and given only on create). */
export interface PlanWrite {
  name: string;
  description: string | null;
  monthlyPriceCents: number;
  maxMembers: number;
  bullets: string[];
  isPublic: boolean;
  sortOrder: number;
}

export interface PlatformPrices {
  showPublicPrices: boolean;
  dependentPackPriceCents: number | null;
  freeDependents: number;
  packSize: number;
}

export interface FinanceRow {
  planId: string;
  name: string;
  priceCents: number;
  schools: number;
  activeSchools: number;
  activeMembers: number;
}

/** What the marketing site may show: public fields only. `plans` is empty while `show` is false. */
export interface PublicPricing {
  show: boolean;
  plans: { id: string; name: string; description: string | null; monthlyPriceCents: number; maxMembers: number; bullets: string[] }[];
  dependentPack: { freeDependents: number; packSize: number; priceCents: number | null } | null;
}

export interface BillingStore {
  plans(): Promise<PlanRecord[]>;
  plan(id: string): Promise<PlanRecord | null>;
  prices(): Promise<PlatformPrices>;
  finance(): Promise<FinanceRow[]>;
  /** Anonymous read for the marketing site; selects public fields only. */
  publicPricing(): Promise<PublicPricing>;
  createPlan(actor: BillingActor, id: string, data: PlanWrite): Promise<"created" | "exists" | "forbidden">;
  updatePlan(actor: BillingActor, id: string, data: PlanWrite): Promise<"updated" | "not_found" | "forbidden">;
  savePrices(actor: BillingActor, data: PlatformPrices): Promise<"saved" | "forbidden">;
}

export interface BillingDeps {
  store: BillingStore;
}
