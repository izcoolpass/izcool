import type { ChangeEntry } from "@/shared/domain/change-history";
import type { EditablePartner, PartnerEditPlan } from "../domain/partner-edit";
import type { StoreStatusName } from "./read-models";

/** The super admin behind an admin action. */
export interface PlatformPartnerActor {
  accountId: string;
  requestIp: string | null;
  isSuperAdmin: boolean;
}

export type PartnerEditOutcome =
  | { changed: string[] }
  | { refusal: Exclude<PartnerEditPlan, { ok: true }> }
  | { conflict: Record<string, string[]> }
  | "not_found";

export interface PartnerEditStore {
  /**
   * ONE transaction as the super admin's session (RLS + guard triggers): locked read of the store and
   * the category names, `decide` (pure), update of only the changed columns, and one
   * `support.partner_update` audit row.
   */
  edit(request: { partnerId: string; reason: string }, decide: (current: EditablePartner, categoryNames: Readonly<Record<string, string>>) => PartnerEditPlan, actor: PlatformPartnerActor): Promise<PartnerEditOutcome>;
  /** The last 20 support edits and status changes of the store, newest first. */
  history(viewer: { accountId: string }, partnerId: string): Promise<ChangeEntry[]>;
}

export interface PartnerEditDeps {
  edits: PartnerEditStore;
}

/** The store as the platform admin sees it: the profile plus what only the directory knows. */
export interface PartnerAdminDetail {
  id: string;
  tradeName: string;
  legalName: string | null;
  cnpj: string | null;
  categoryId: string;
  categoryName: string;
  description: string | null;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
  website: string | null;
  /** Reais as "45.90", or null. */
  avgTicket: string | null;
  status: StoreStatusName;
  createdAt: string;
  schools: number;
  redemptions30d: number;
}
