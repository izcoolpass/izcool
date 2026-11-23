// Domain
export { ACTIVATION_TYPES, DOC_META, DOC_TYPES, isLegalDocType, type LegalDocType, type VersionMeta, type VersionStatus } from "./domain/documents";
export { effectiveVersion, pendingDocuments, versionStatus, type AccountVersion } from "./domain/effective";
export { parseLegalText, type Block, type Inline } from "./domain/light-format";
export { BODY_MAX, MAX_DAYS_AHEAD, normalizeBody, saoPauloToday, TITLE_MAX, TITLE_MIN, validatePublish, addDays } from "./domain/publish";
export { versionName } from "./domain/version-name";

// Use cases (called by thin Server Action adapters in src/app with `privacyDeps()` / `privacyActor()`)
export { documentsOverview, getDocumentVersion, getDraft, getEffectiveDocuments, getPublicTerms, getScheduledVersion, listVersions, pendingAcceptances } from "./application/read";
export { acceptDocuments, cancelScheduled, discardDraft, publishDocument, saveDraft } from "./application/write";
export { publishSchema, saveDraftSchema, type PublishInput, type SaveDraftInput } from "./application/schemas";
export type {
  Draft, DocumentOverview, DocumentVersion, PendingDocument, PrivacyActor, PrivacyDeps, PrivacyStore, PublicTerms, RequestContext, VersionSummary,
} from "./application/ports";

// Infrastructure
export { privacyActor, privacyDeps } from "./infrastructure/wiring";
export { effectiveVersionsIn } from "./infrastructure/effective-in";

// UI
export { LegalText } from "./ui/legal-text";
export { LegalBodyEditor, type LegalBodyEditorProps } from "./ui/legal-body-editor";
