import { describe, expect, it } from "vitest";
import { effectiveVersion, pendingDocuments, versionStatus, type AccountVersion, type VersionMeta } from "@/modules/privacy";

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const v = (version: string, effective: string, extra: Partial<AccountVersion> = {}): AccountVersion => ({
  docType: "termos_uso", version, effectiveAt: d(effective), publishedAt: d(effective), requiresReacceptance: false, accepted: false, ...extra,
});
const NOW = d("2026-12-01");

describe("effective version (D126)", () => {
  it("picks the greatest effective date not after the moment", () => {
    const list = [v("a", "2026-01-01"), v("b", "2026-06-01"), v("c", "2027-01-01")];
    expect(effectiveVersion(list, NOW)?.version).toBe("b");
  });

  it("breaks a tie by the later publication", () => {
    const early = { ...v("a", "2026-06-01"), publishedAt: new Date("2026-05-01T10:00:00Z") };
    const late = { ...v("b", "2026-06-01"), publishedAt: new Date("2026-05-01T11:00:00Z") };
    expect(effectiveVersion([late, early], NOW)?.version).toBe("b");
  });

  it("is null when nothing is in force yet", () => {
    expect(effectiveVersion([v("a", "2027-01-01")], NOW)).toBeNull();
    expect(effectiveVersion([], NOW)).toBeNull();
  });

  it("labels vigente, agendada and anterior", () => {
    const all: VersionMeta[] = [v("a", "2026-01-01"), v("b", "2026-06-01"), v("c", "2027-01-01")];
    expect(all.map((x) => versionStatus(x, all, NOW))).toEqual(["anterior", "vigente", "agendada"]);
  });
});

describe("gate rule (D126)", () => {
  it("is not pending when the effective version was accepted", () => {
    expect(pendingDocuments([v("a", "2026-01-01", { accepted: true })], NOW)).toEqual([]);
  });

  it("is pending when the account never accepted any version of the document", () => {
    expect(pendingDocuments([v("a", "2026-01-01")], NOW).map((p) => p.version)).toEqual(["a"]);
  });

  it("is pending when the account accepted an older version and a later one asked for re-acceptance", () => {
    const list = [v("a", "2026-01-01", { accepted: true }), v("b", "2026-06-01", { requiresReacceptance: true })];
    expect(pendingDocuments(list, NOW).map((p) => p.version)).toEqual(["b"]);
  });

  it("is not pending when no version after the accepted one asked for re-acceptance", () => {
    const list = [v("a", "2026-01-01", { accepted: true }), v("b", "2026-06-01")];
    expect(pendingDocuments(list, NOW)).toEqual([]);
  });

  it("counts an intermediate version that asked, even if the newest did not", () => {
    const list = [v("a", "2026-01-01", { accepted: true }), v("b", "2026-03-01", { requiresReacceptance: true }), v("c", "2026-06-01")];
    expect(pendingDocuments(list, NOW).map((p) => p.version)).toEqual(["c"]);
  });

  it("ignores a re-acceptance flag on a version the account already accepted past", () => {
    const list = [v("a", "2026-01-01", { requiresReacceptance: true }), v("b", "2026-03-01", { accepted: true }), v("c", "2026-06-01")];
    expect(pendingDocuments(list, NOW)).toEqual([]);
  });

  it("ignores a scheduled version until it is in force", () => {
    const list = [v("a", "2026-01-01", { accepted: true }), v("b", "2027-01-01", { requiresReacceptance: true })];
    expect(pendingDocuments(list, NOW)).toEqual([]);
    expect(pendingDocuments(list, d("2027-01-02")).map((p) => p.version)).toEqual(["b"]);
  });

  it("is never pending for a document with no version in force", () => {
    expect(pendingDocuments([v("a", "2027-01-01")], NOW)).toEqual([]);
  });

  it("decides each document on its own", () => {
    const contract = { ...v("c1", "2026-01-01"), docType: "contrato_escola" as const };
    const list = [v("a", "2026-01-01", { accepted: true }), contract];
    expect(pendingDocuments(list, NOW).map((p) => p.docType)).toEqual(["contrato_escola"]);
  });
});
