import { fail, ok, type Result } from "@/shared/kernel/result";
import { DOC_META, DOC_TYPES, type LegalDocType } from "../domain/documents";
import { effectiveVersion, versionStatus } from "../domain/effective";
import type { Draft, DocumentOverview, DocumentVersion, PendingDocument, PrivacyActor, PrivacyDeps, PublicTerms, VersionSummary } from "./ports";

/** Public documents are readable by anyone; the contracts only by a super admin. */
function mayRead(actor: PrivacyActor | null, types: readonly LegalDocType[]): boolean {
  return types.every((t) => DOC_META[t].isPublic) || actor?.isSuperAdmin === true;
}

/** The version in force of each type at `at` (default: now), with its text. */
export async function getEffectiveDocuments(
  deps: PrivacyDeps,
  actor: PrivacyActor | null,
  types: readonly LegalDocType[],
  at: Date | null = null,
): Promise<Result<DocumentVersion[]>> {
  if (!mayRead(actor, types)) return fail("FORBIDDEN");
  return ok(await deps.store.effective(types, at));
}

/** One stored version with its text and hash. */
export async function getDocumentVersion(deps: PrivacyDeps, actor: PrivacyActor | null, type: LegalDocType, version: string): Promise<Result<DocumentVersion>> {
  if (!mayRead(actor, [type])) return fail("FORBIDDEN");
  const found = await deps.store.version(type, version);
  return found ? ok(found) : fail("NOT_FOUND");
}

/** The version of a public document that is scheduled for the future, if any (for "Nova versão vigente a partir de…"). */
export async function getScheduledVersion(deps: PrivacyDeps, type: LegalDocType): Promise<Result<DocumentVersion | null>> {
  if (!DOC_META[type].isPublic) return fail("FORBIDDEN");
  return ok(await deps.store.scheduled(type));
}

/** The public documents in force plus their scheduled next versions, in one read (the /termos page). */
export async function getPublicTerms(deps: PrivacyDeps, types: readonly LegalDocType[]): Promise<Result<PublicTerms>> {
  if (!mayRead(null, types)) return fail("FORBIDDEN");
  return ok(await deps.store.publicTerms(types));
}

async function summaries(deps: PrivacyDeps, types: readonly LegalDocType[]): Promise<VersionSummary[]> {
  const at = deps.now();
  const rows = await deps.store.versions(types);
  const metas = rows.map((r) => ({ docType: r.docType, version: r.version, effectiveAt: new Date(r.effectiveAt), publishedAt: new Date(r.publishedAt), requiresReacceptance: r.requiresReacceptance }));
  return rows.map((row, i) => ({ ...row, status: versionStatus(metas[i]!, metas, at) }));
}

/** Super admin. Title, version, effective and published dates, re-acceptance, who published, acceptance count and status. Newest first. */
export async function listVersions(deps: PrivacyDeps, actor: PrivacyActor, type: LegalDocType): Promise<Result<VersionSummary[]>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  return ok(await summaries(deps, [type]));
}

/** Super admin. One card per document: the version in force, the scheduled one and whether a draft exists. */
export async function documentsOverview(deps: PrivacyDeps, actor: PrivacyActor): Promise<Result<DocumentOverview[]>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const [all, drafts] = await Promise.all([summaries(deps, DOC_TYPES), deps.store.draftTypes()]);
  return ok(
    DOC_TYPES.map((docType) => {
      const own = all.filter((v) => v.docType === docType);
      const current = effectiveVersion(own.filter((v) => v.status !== "agendada").map((v) => ({ ...v, effectiveAt: new Date(v.effectiveAt), publishedAt: new Date(v.publishedAt) })), deps.now());
      return {
        docType,
        current: own.find((v) => v.version === current?.version) ?? null,
        scheduled: own.find((v) => v.status === "agendada") ?? null,
        hasDraft: drafts.includes(docType),
      };
    }),
  );
}

export async function getDraft(deps: PrivacyDeps, actor: PrivacyActor, type: LegalDocType): Promise<Result<Draft | null>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  return ok(await deps.store.draft(type));
}

/**
 * The documents this account still has to accept (gate rule, D126), each with its text. One query when
 * nothing is pending. `accountId` comes from the session, never from input.
 */
export function pendingAcceptances(deps: PrivacyDeps, accountId: string): Promise<PendingDocument[]> {
  return deps.store.pending(accountId);
}
