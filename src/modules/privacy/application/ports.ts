import type { LegalDocType, VersionStatus } from "../domain/documents";
import type { AccountVersion } from "../domain/effective";

/** Who is acting. `isSuperAdmin` is decided by the adapter from the verified session, never from input. */
export interface PrivacyActor {
  accountId: string;
  requestIp: string | null;
  isSuperAdmin: boolean;
}

/** Where a request came from; recorded with a consent. */
export interface RequestContext {
  ip: string | null;
  userAgent: string | null;
}

/** One stored version of a document. Dates are ISO strings (safe to hand to a page). */
export interface DocumentVersion {
  docType: LegalDocType;
  version: string;
  title: string | null;
  /** Null only for a legacy version whose text was never recovered. */
  body: string | null;
  bodyHash: string;
  effectiveAt: string;
  publishedAt: string;
  requiresReacceptance: boolean;
  publishedByName: string | null;
}

export interface VersionSummary extends Omit<DocumentVersion, "body"> {
  acceptances: number;
  status: VersionStatus;
}

export interface Draft {
  docType: LegalDocType;
  title: string;
  body: string;
  requiresReacceptance: boolean;
  /** `YYYY-MM-DD` or null (= today). */
  effectiveOn: string | null;
  updatedAt: string;
}

export interface DocumentOverview {
  docType: LegalDocType;
  /** The version in force, with its acceptance count. */
  current: VersionSummary | null;
  scheduled: VersionSummary | null;
  hasDraft: boolean;
}

export interface PendingDocument {
  docType: LegalDocType;
  version: string;
  title: string;
  body: string | null;
  bodyHash: string;
  effectiveAt: string;
}

export interface PublishPlan {
  docType: LegalDocType;
  title: string;
  body: string;
  /** `YYYY-MM-DD` in America/Sao_Paulo. */
  effectiveOn: string;
  requiresReacceptance: boolean;
}

export type PublishOutcome =
  | { kind: "published"; version: string; effectiveAt: string }
  | { kind: "scheduled_exists"; version: string }
  | { kind: "forbidden" };

export type CancelOutcome = "cancelled" | "not_found" | "not_scheduled" | "has_consents" | "forbidden";

export interface AcceptRequest {
  docType: LegalDocType;
  version: string;
}

export type AcceptOutcome = { kind: "accepted"; count: number } | { kind: "not_pending" } | { kind: "no_account" };

/** The pending rule needs the server clock (`at`) together with the account's versions. */
export interface AccountVersions {
  at: Date;
  versions: AccountVersion[];
}

/** The versions in force of some types and, per type, the one scheduled for the future (if any). */
export interface PublicTerms {
  effective: DocumentVersion[];
  scheduled: Partial<Record<LegalDocType, DocumentVersion>>;
}

export interface PrivacyStore {
  /** The version in force of each type at `at`, with its text. Types with none in force are absent. */
  effective(types: readonly LegalDocType[], at: Date | null): Promise<DocumentVersion[]>;
  /** `effective` + `scheduled` of the types in ONE transaction (the public /termos page). */
  publicTerms(types: readonly LegalDocType[]): Promise<PublicTerms>;
  version(type: LegalDocType, version: string): Promise<DocumentVersion | null>;
  /** All versions of the types, newest first, without text; `status` is filled by the use case. */
  versions(types: readonly LegalDocType[]): Promise<Omit<VersionSummary, "status">[]>;
  scheduled(type: LegalDocType): Promise<DocumentVersion | null>;
  draft(type: LegalDocType): Promise<Draft | null>;
  draftTypes(): Promise<LegalDocType[]>;
  saveDraft(actor: PrivacyActor, draft: Omit<Draft, "updatedAt">): Promise<"saved" | "forbidden">;
  discardDraft(actor: PrivacyActor, type: LegalDocType): Promise<"discarded" | "forbidden">;
  publish(actor: PrivacyActor, plan: PublishPlan): Promise<PublishOutcome>;
  cancelScheduled(actor: PrivacyActor, type: LegalDocType, version: string): Promise<CancelOutcome>;
  /** The pending documents of one account (rule in the domain), with their texts, in one transaction. */
  pending(accountId: string): Promise<PendingDocument[]>;
  accept(accountId: string, items: readonly AcceptRequest[], request: RequestContext): Promise<AcceptOutcome>;
}

export interface PrivacyDeps {
  store: PrivacyStore;
  now: () => Date;
}
