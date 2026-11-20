import { describe, expect, it, vi } from "vitest";
import type { RateCheck } from "@/modules/security";
import { eraseMember, retentionCandidates, runRetention, SYSTEM } from "@/modules/membership/application/erasure";
import type { EraseOutcome, ErasureDeps, ErasureTarget, RetentionCandidate } from "@/modules/membership/application/ports";
import { eraseMemberInput, RETENTION_BATCH, RETENTION_LIST_LIMIT } from "@/modules/membership/domain/erasure";

const ADMIN = { accountId: "11111111-1111-4111-8111-111111111111", requestIp: "203.0.113.9", isSuperAdmin: true };
const STAFF = { ...ADMIN, isSuperAdmin: false };
const PATH = "44444444-4444-4444-8444-444444444444/66666666-6666-4666-8666-666666666666.webp";

const candidate = (n: number): RetentionCandidate => ({
  memberId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  schoolName: "Escola Teste",
  memberCode: "KNN-7F4K2",
  kind: "student",
  status: "graduated",
  closedAt: "2025-01-10T12:00:00.000+00:00",
});

function deps(options: { outcomes?: EraseOutcome[]; candidates?: RetentionCandidate[]; total?: number; exhausted?: boolean; storageFails?: boolean; authFails?: boolean } = {}) {
  const outcomes = [...(options.outcomes ?? [])];
  const rows = options.candidates ?? [];
  const d = {
    erasures: {
      candidates: vi.fn(async (limit: number) => ({ total: options.total ?? rows.length, rows: rows.slice(0, limit) })),
      erase: vi.fn(async (_target: ErasureTarget): Promise<EraseOutcome> => outcomes.shift() ?? { erased: 1, photoPaths: [], accountIds: [] }),
    },
    photoFiles: {
      remove: vi.fn(async () => {
        if (options.storageFails) throw new Error("storage down");
      }),
    },
    accounts: {
      remove: vi.fn(async (ids: readonly string[]) => (options.authFails ? ids.length : 0)),
    },
    limiter: { hit: vi.fn(async (_checks: readonly RateCheck[]) => ({ allowed: !options.exhausted, retryAfterSeconds: 120 })) },
    events: { record: vi.fn(async () => undefined) },
  } satisfies ErasureDeps;
  return d;
}

const request = { memberCode: "knn 7f4k2", reason: "data_subject_request", justification: "Pedido por e-mail em 10/10/2026." };

describe("erasure input (D100)", () => {
  it("normalizes the code and requires a justification only for a data-subject request", () => {
    expect(eraseMemberInput.parse(request)).toEqual({ memberCode: "KNN-7F4K2", reason: "data_subject_request", justification: "Pedido por e-mail em 10/10/2026." });
    expect(eraseMemberInput.parse({ memberCode: "KNN-7F4K2", reason: "retention", justification: " " })).toMatchObject({ justification: null });
    const missing = eraseMemberInput.safeParse({ ...request, justification: "  " });
    expect(missing.success || missing.error.issues.map((i) => i.path.join("."))).toEqual(["justification"]);
    expect(eraseMemberInput.safeParse({ ...request, justification: "x".repeat(501) }).success).toBe(false);
    expect(eraseMemberInput.safeParse({ ...request, memberCode: "nada" }).success).toBe(false);
    expect(eraseMemberInput.safeParse({ ...request, reason: "porque sim" }).success).toBe(false);
  });
});

describe("eraseMember (D57, D100)", () => {
  it("only the super admin erases, before anything is counted or read", async () => {
    const d = deps();
    expect(await eraseMember(d, STAFF, request)).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    expect(d.limiter.hit).not.toHaveBeenCalled();
    expect(d.erasures.erase).not.toHaveBeenCalled();
  });

  it("erases by the normalized code with the justification, then deletes the photo files", async () => {
    const d = deps({ outcomes: [{ erased: 2, photoPaths: [PATH], accountIds: [] }] });
    expect(await eraseMember(d, ADMIN, request)).toEqual({ success: true, data: { erased: 2, filesPending: 0, accountsPending: 0 } });
    expect(d.erasures.erase).toHaveBeenCalledWith({ memberCode: "KNN-7F4K2" }, "data_subject_request", "Pedido por e-mail em 10/10/2026.", { accountId: ADMIN.accountId, requestIp: ADMIN.requestIp });
    expect(d.photoFiles.remove).toHaveBeenCalledWith([PATH]);
  });

  it("refuses a data-subject request without a justification, without erasing", async () => {
    const d = deps();
    const result = await eraseMember(d, ADMIN, { ...request, justification: "" });
    expect(result).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED", fields: { justification: [expect.any(String)] } } });
    expect(d.erasures.erase).not.toHaveBeenCalled();
  });

  it("answers an unknown code and a card still within its retention", async () => {
    expect(await eraseMember(deps({ outcomes: ["not_found"] }), ADMIN, request)).toMatchObject({ success: false, error: { code: "NOT_FOUND", fields: { memberCode: [expect.any(String)] } } });
    const early = await eraseMember(deps({ outcomes: ["not_due"] }), ADMIN, { memberCode: "KNN-7F4K2", reason: "retention", justification: "" });
    expect(early).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED" } });
  });

  it("the erasure stands when Storage fails; the leftover files are reported", async () => {
    const d = deps({ outcomes: [{ erased: 1, photoPaths: [PATH, PATH], accountIds: [] }], storageFails: true });
    expect(await eraseMember(d, ADMIN, request)).toEqual({ success: true, data: { erased: 1, filesPending: 2, accountsPending: 0 } });
  });

  it("is rate limited per account and records the event", async () => {
    const d = deps({ exhausted: true });
    expect(await eraseMember(d, ADMIN, request)).toMatchObject({ success: false, error: { code: "RATE_LIMITED", retryAfterSeconds: 120 } });
    expect(d.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "rate_limit.erasure", actorAccountId: ADMIN.accountId }));
    expect(d.erasures.erase).not.toHaveBeenCalled();
  });
});

describe("runRetention (D56, D60)", () => {
  it("erases every candidate with reason retention, one at a time, and sums the report", async () => {
    const d = deps({
      candidates: [candidate(1), candidate(2), candidate(3)],
      outcomes: [{ erased: 2, photoPaths: [PATH], accountIds: [] }, "not_found", { erased: 1, photoPaths: [], accountIds: [] }],
    });
    expect(await runRetention(d, ADMIN)).toEqual({ success: true, data: { erased: 3, filesPending: 0, accountsPending: 0, skipped: 1, remaining: false } });
    expect(d.erasures.candidates).toHaveBeenCalledWith(RETENTION_BATCH);
    expect(d.erasures.erase.mock.calls.map((c) => c[0])).toEqual([1, 2, 3].map((n) => ({ memberId: candidate(n).memberId })));
    expect(d.erasures.erase).toHaveBeenCalledWith(expect.anything(), "retention", null, { accountId: ADMIN.accountId, requestIp: ADMIN.requestIp });
    expect(d.photoFiles.remove).toHaveBeenCalledTimes(1);
  });

  it("the scheduled job runs as the system: no actor, no rate limit", async () => {
    const d = deps({ candidates: [candidate(1)] });
    expect(await runRetention(d, SYSTEM)).toMatchObject({ success: true, data: { erased: 1 } });
    expect(d.erasures.erase).toHaveBeenCalledWith({ memberId: candidate(1).memberId }, "retention", null, null);
    expect(d.limiter.hit).not.toHaveBeenCalled();
  });

  it("says when more candidates are left than one run handles, and counts files left behind", async () => {
    const d = deps({ candidates: [candidate(1)], total: RETENTION_BATCH + 5, outcomes: [{ erased: 1, photoPaths: [PATH], accountIds: [] }], storageFails: true });
    expect(await runRetention(d, ADMIN)).toEqual({ success: true, data: { erased: 1, filesPending: 1, accountsPending: 0, skipped: 0, remaining: true } });
  });

  it("refuses anyone but the super admin", async () => {
    const d = deps({ candidates: [candidate(1)] });
    expect(await runRetention(d, STAFF)).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    expect(d.erasures.candidates).not.toHaveBeenCalled();
  });
});

describe("retentionCandidates", () => {
  it("lists for the super admin only, capped for the screen", async () => {
    const d = deps({ candidates: [candidate(1)] });
    expect(await retentionCandidates(d, STAFF)).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    expect(await retentionCandidates(d, ADMIN)).toEqual({ success: true, data: { total: 1, rows: [candidate(1)] } });
    expect(d.erasures.candidates).toHaveBeenCalledWith(RETENTION_LIST_LIMIT);
  });
});
