export const PARTNER_STATUSES = ["pending", "active", "paused", "blocked"] as const;
export type PartnerStatus = (typeof PARTNER_STATUSES)[number];

/** US1.2 — the super admin moves a store between active, paused and blocked. */
export const PARTNER_ADMIN_TARGETS: Record<PartnerStatus, readonly PartnerStatus[]> = {
  pending: ["active", "blocked"],
  active: ["paused", "blocked"],
  paused: ["active", "blocked"],
  blocked: ["active"],
};

export const PARTNER_STATUS_LABEL: Record<PartnerStatus, string> = {
  pending: "Aguardando",
  active: "Ativa",
  paused: "Pausada",
  blocked: "Bloqueada",
};
