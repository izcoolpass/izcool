/**
 * How a parceria reads on the network panel (D96): the partnership's own status combined with the
 * store's. Only "active" means the school's members can use the store's benefícios today.
 */
export const PARTNERSHIP_STATUSES = ["pending", "active", "paused", "ended"] as const;
export const STORE_STATUSES = ["pending", "active", "paused", "blocked"] as const;
export type PartnershipStatus = (typeof PARTNERSHIP_STATUSES)[number];
export type StoreStatus = (typeof STORE_STATUSES)[number];

export type PartnershipState = "active" | "waiting_store" | "paused" | "ended" | "blocked";

export function partnershipState(partnership: PartnershipStatus, store: StoreStatus): PartnershipState {
  if (partnership === "ended") return "ended";
  if (store === "blocked") return "blocked";
  if (partnership === "pending" || store === "pending") return "waiting_store";
  if (partnership === "paused" || store === "paused") return "paused";
  return "active";
}
