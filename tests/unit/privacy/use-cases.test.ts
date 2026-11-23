import { describe, expect, it, vi } from "vitest";
import { acceptDocuments, cancelScheduled, discardDraft, getEffectiveDocuments, getPublicTerms, listVersions, publishDocument, saveDraft, type PrivacyActor, type PrivacyDeps, type PrivacyStore } from "@/modules/privacy";

const NOW = new Date("2026-11-23T15:00:00Z");
const admin: PrivacyActor = { accountId: "00000000-0000-4000-8000-000000000001", requestIp: null, isSuperAdmin: true };
const other: PrivacyActor = { ...admin, isSuperAdmin: false };
const input = { docType: "termos_uso", title: "Termos de Uso", body: "Texto.", effectiveOn: "2026-11-23", requiresReacceptance: true };
const request = { ip: null, userAgent: null };

function deps(store: Record<string, unknown> = {}): PrivacyDeps {
  const spy = new Proxy(store, { get: (target, key: string) => target[key] ?? vi.fn() });
  return { store: spy as unknown as PrivacyStore, now: () => NOW };
}

describe("super admin guard (D126)", () => {
  it("refuses every mutation and admin read for a non-super-admin without touching the store", async () => {
    const store = { saveDraft: vi.fn(), discardDraft: vi.fn(), publish: vi.fn(), cancelScheduled: vi.fn(), versions: vi.fn(), effective: vi.fn() };
    const d = deps(store);
    const results = await Promise.all([
      saveDraft(d, other, { docType: "termos_uso", title: "x", body: "y", requiresReacceptance: false, effectiveOn: null }),
      discardDraft(d, other, { docType: "termos_uso" }),
      publishDocument(d, other, input),
      cancelScheduled(d, other, { docType: "termos_uso", version: "2026-12-01" }),
      listVersions(d, other, "termos_uso"),
      getEffectiveDocuments(d, other, ["contrato_escola"]),
      getEffectiveDocuments(d, null, ["termo_parceiro"]),
    ]);
    for (const r of results) expect(r).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    for (const fn of Object.values(store)) expect(fn).not.toHaveBeenCalled();
  });

  it("lets anyone read the public documents", async () => {
    const effective = vi.fn().mockResolvedValue([]);
    expect(await getEffectiveDocuments(deps({ effective }), null, ["termos_uso", "privacidade"])).toEqual({ success: true, data: [] });
    expect(effective).toHaveBeenCalledOnce();
  });
});

describe("getPublicTerms", () => {
  it("reads effective and scheduled together in one store call, public documents only", async () => {
    const publicTerms = vi.fn().mockResolvedValue({ effective: [], scheduled: {} });
    expect(await getPublicTerms(deps({ publicTerms }), ["termos_uso", "privacidade"])).toEqual({ success: true, data: { effective: [], scheduled: {} } });
    expect(publicTerms).toHaveBeenCalledOnce();
    expect(await getPublicTerms(deps({ publicTerms }), ["contrato_escola"])).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    expect(publicTerms).toHaveBeenCalledOnce();
  });
});

describe("publishDocument", () => {
  it("validates before the store and maps a scheduled conflict", async () => {
    const publish = vi.fn().mockResolvedValue({ kind: "scheduled_exists", version: "2026-12-01" });
    expect(await publishDocument(deps({ publish }), admin, { ...input, body: " " })).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED", fields: { body: expect.any(Array) } } });
    expect(publish).not.toHaveBeenCalled();
    expect(await publishDocument(deps({ publish }), admin, input)).toMatchObject({ success: false, error: { code: "CONFLICT" } });
  });

  it("passes the normalised plan and returns the version", async () => {
    const publish = vi.fn().mockResolvedValue({ kind: "published", version: "2026-11-23", effectiveAt: "2026-11-23T15:00:00.000Z" });
    const out = await publishDocument(deps({ publish }), admin, { ...input, title: "  Termos de Uso ", body: "A\r\n\r\nB\r\n" });
    expect(out).toEqual({ success: true, data: { version: "2026-11-23", effectiveAt: "2026-11-23T15:00:00.000Z" } });
    expect(publish).toHaveBeenCalledWith(admin, { docType: "termos_uso", title: "Termos de Uso", body: "A\n\nB", effectiveOn: "2026-11-23", requiresReacceptance: true });
  });
});

describe("cancelScheduled and acceptDocuments", () => {
  it("explains why a schedule cannot be cancelled", async () => {
    const store = { cancelScheduled: vi.fn().mockResolvedValue("has_consents") };
    expect(await cancelScheduled(deps(store), admin, { docType: "termos_uso", version: "2026-12-01" })).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED" } });
  });

  it("validates the items and takes the account id from the caller", async () => {
    const accept = vi.fn().mockResolvedValue({ kind: "accepted", count: 1 });
    const d = deps({ accept });
    expect(await acceptDocuments(d, "acc", [], request)).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
    const smuggled = [{ docType: "termos_uso", version: "2026-11-22", accountId: "someone-else" }];
    expect(await acceptDocuments(d, "acc", smuggled, request)).toEqual({ success: true, data: { count: 1 } });
    expect(accept).toHaveBeenCalledWith("acc", [{ docType: "termos_uso", version: "2026-11-22" }], request);
  });

  it("answers a stale acceptance with a precondition failure", async () => {
    const accept = vi.fn().mockResolvedValue({ kind: "not_pending" });
    expect(await acceptDocuments(deps({ accept }), "acc", [{ docType: "termos_uso", version: "2026-11-22" }], request)).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED" } });
  });
});
