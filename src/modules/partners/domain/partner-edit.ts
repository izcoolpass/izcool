import { z } from "zod";
import { toChangeEntry, type ChangeEntry, type ChangeSpec, type HistoryRecord } from "@/shared/domain/change-history";
import { formatBrl } from "@/shared/domain/money";
import { PARTNER_STATUS_LABEL, type PartnerStatus } from "./partner-status";
import { partnerProfileInput } from "./profile";

/**
 * D133 — the super admin edits a store as support. The fields and their CHECKs are the ones the
 * owner edits (partnerProfileInput); logo and cover stay with the owner. Business data is audited
 * old → new; the store's phone numbers only as "changed".
 */

export const EDIT_REASON_MIN = 10;
export const EDIT_REASON_MAX = 500;
export const NOTHING_CHANGED_MESSAGE = "Nada mudou.";

export const partnerEditInput = partnerProfileInput.extend({
  partnerId: z.uuid(),
  reason: z.string().trim().min(EDIT_REASON_MIN, `Explique o motivo (mínimo ${EDIT_REASON_MIN} caracteres).`).max(EDIT_REASON_MAX, `Use no máximo ${EDIT_REASON_MAX} caracteres.`),
});
export type PartnerEditPatch = z.output<typeof partnerEditInput>;

/** The store as stored; `avgTicket` is the decimal text of the column ("45.90"). */
export interface EditablePartner {
  tradeName: string;
  legalName: string | null;
  cnpj: string | null;
  categoryId: string;
  description: string | null;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
  website: string | null;
  avgTicket: string | null;
}

export type PartnerChanges = Partial<EditablePartner>;

export type PartnerEditPlan =
  | { ok: true; changes: PartnerChanges; before: Record<string, string | null>; after: Record<string, string | null> }
  | { ok: false; reason: "nothing_changed" }
  | { ok: false; reason: "invalid"; fields: Record<string, string[]> };

const AUDIT_KEY: Record<keyof EditablePartner, string> = {
  tradeName: "trade_name", legalName: "legal_name", cnpj: "cnpj", categoryId: "category", description: "description",
  phone: "phone", whatsapp: "whatsapp", instagram: "instagram", website: "website", avgTicket: "avg_ticket",
};
const KEYS = Object.keys(AUDIT_KEY) as Array<keyof EditablePartner>;
const PERSONAL = new Set(["phone", "whatsapp"]);

/** Decides what an edit writes. Pure: the store hands over the locked row and the names of every category. */
export function planPartnerEdit(current: EditablePartner, patch: PartnerEditPatch, categoryNames: Readonly<Record<string, string>>): PartnerEditPlan {
  const changes: PartnerChanges = {};
  for (const key of KEYS) if (patch[key] !== current[key]) Object.assign(changes, { [key]: patch[key] });

  const invalid: Record<string, string[]> = {};
  if (changes.categoryId !== undefined && !(changes.categoryId in categoryNames)) invalid.categoryId = ["Escolha a categoria da loja."];
  if (changes.cnpj === null && current.cnpj !== null) invalid.cnpj = ["O CNPJ pode ser corrigido, mas não apagado."];
  if (Object.keys(invalid).length > 0) return { ok: false, reason: "invalid", fields: invalid };
  const keys = KEYS.filter((k) => changes[k] !== undefined);
  if (keys.length === 0) return { ok: false, reason: "nothing_changed" };

  const before: Record<string, string | null> = {};
  const after: Record<string, string | null> = {};
  for (const key of keys) {
    const name = AUDIT_KEY[key];
    if (PERSONAL.has(name)) {
      before[name] = null;
      after[name] = "changed";
    } else if (key === "categoryId") {
      before[name] = categoryNames[current.categoryId] ?? current.categoryId;
      after[name] = categoryNames[changes.categoryId!] ?? changes.categoryId!;
    } else {
      before[name] = current[key];
      after[name] = changes[key] ?? null;
    }
  }
  return { ok: true, changes, before, after };
}

// ---------------------------------------------------------------------------------------------
// The "Alterações" card of a store
// ---------------------------------------------------------------------------------------------

export const PARTNER_EDIT_ACTIONS = ["support.partner_update", "partner.status"] as const;

const PARTNER_SPEC: ChangeSpec = {
  titles: { "support.partner_update": "Dados da loja editados", "partner.status": "Situação da loja alterada" },
  labels: {
    trade_name: "Nome da loja", legal_name: "Razão social", cnpj: "CNPJ", category: "Categoria", description: "Descrição", phone: "Telefone",
    whatsapp: "WhatsApp", instagram: "Instagram", website: "Site", avg_ticket: "Ticket médio", status: "Situação",
  },
  personal: PERSONAL,
  format: (key, value) => {
    if (value === null || value === undefined || value === "") return "vazio";
    if (key === "status") return PARTNER_STATUS_LABEL[value as PartnerStatus] ?? String(value);
    if (key === "avg_ticket") return formatBrl(Math.round(Number(value) * 100));
    return String(value);
  },
};

export const toPartnerEditEntry = (r: HistoryRecord): ChangeEntry => toChangeEntry(r, PARTNER_SPEC);
