import type { LegalDocType, VersionMeta, VersionStatus } from "./documents";

type Ordered = Pick<VersionMeta, "effectiveAt" | "publishedAt">;

/** Oldest first: by effective date, then by when it was published. */
export function compareVersions(a: Ordered, b: Ordered): number {
  return a.effectiveAt.getTime() - b.effectiveAt.getTime() || a.publishedAt.getTime() - b.publishedAt.getTime();
}

/** The version in force at `at`: the greatest `effectiveAt <= at` (tie: the later published). None = the document is not in force. */
export function effectiveVersion<T extends Ordered>(versions: readonly T[], at: Date): T | null {
  let best: T | null = null;
  for (const v of versions) {
    if (v.effectiveAt.getTime() > at.getTime()) continue;
    if (best === null || compareVersions(v, best) > 0) best = v;
  }
  return best;
}

/** vigente = the one in force; agendada = still in the future; anterior = replaced. */
export function versionStatus(version: VersionMeta, all: readonly VersionMeta[], at: Date): VersionStatus {
  if (version.effectiveAt.getTime() > at.getTime()) return "agendada";
  const current = effectiveVersion(
    all.filter((v) => v.docType === version.docType),
    at,
  );
  return current !== null && current.version === version.version ? "vigente" : "anterior";
}

export interface AccountVersion extends VersionMeta {
  /** The account has a consent for exactly this version. */
  accepted: boolean;
}

function pendingForDoc(versions: readonly AccountVersion[], at: Date): AccountVersion | null {
  const current = effectiveVersion(versions, at);
  if (current === null || current.accepted) return null;
  const accepted = versions.filter((v) => v.accepted);
  if (accepted.length === 0) return current;
  const last = accepted.reduce((a, b) => (compareVersions(b, a) > 0 ? b : a));
  if (compareVersions(last, current) >= 0) return null;
  // Accepted an older version: asked again only if something after it, up to the current one, asked for re-acceptance.
  const asked = versions.some((v) => v.requiresReacceptance && compareVersions(v, last) > 0 && compareVersions(v, current) <= 0);
  return asked ? current : null;
}

/**
 * The gate rule (D126). `versions` are the versions of the documents THIS account must accept
 * (with `accepted` per version). Returns the effective version of each document that is pending.
 */
export function pendingDocuments(versions: readonly AccountVersion[], at: Date): AccountVersion[] {
  const byDoc = new Map<LegalDocType, AccountVersion[]>();
  for (const v of versions) byDoc.set(v.docType, [...(byDoc.get(v.docType) ?? []), v]);
  const pending: AccountVersion[] = [];
  for (const list of byDoc.values()) {
    const p = pendingForDoc(list, at);
    if (p) pending.push(p);
  }
  return pending;
}
