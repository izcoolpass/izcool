/** The four legal documents the super admin edits (D126). The enum `app.consent_doc` has more values; these are the ones in use. */
export const DOC_TYPES = ["termos_uso", "privacidade", "contrato_escola", "termo_parceiro"] as const;
export type LegalDocType = (typeof DOC_TYPES)[number];

/** Role whose holders must accept a document; null = every account. Super admins are never gated. */
export type AudienceRole = "school_admin" | "partner_owner";

export const DOC_META: Record<LegalDocType, { defaultTitle: string; audience: AudienceRole | null; isPublic: boolean }> = {
  termos_uso: { defaultTitle: "Termos de Uso", audience: null, isPublic: true },
  privacidade: { defaultTitle: "Política de Privacidade", audience: null, isPublic: true },
  contrato_escola: { defaultTitle: "Contrato da escola", audience: "school_admin", isPublic: false },
  termo_parceiro: { defaultTitle: "Termo do parceiro", audience: "partner_owner", isPublic: false },
};

/** Documents accepted when an account is activated (D42). */
export const ACTIVATION_TYPES: readonly LegalDocType[] = ["termos_uso", "privacidade"];

export function isLegalDocType(value: string): value is LegalDocType {
  return (DOC_TYPES as readonly string[]).includes(value);
}

/** A stored version, without its text. Dates are instants; ordering is by `effectiveAt`, ties by `publishedAt`. */
export interface VersionMeta {
  docType: LegalDocType;
  version: string;
  effectiveAt: Date;
  publishedAt: Date;
  requiresReacceptance: boolean;
}

export type VersionStatus = "vigente" | "agendada" | "anterior";
