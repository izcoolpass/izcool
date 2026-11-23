import { describe, expect, it, vi } from "vitest";
import type { RateCheck } from "@/modules/security";
import { cancelGuardianRequest, claimGuardian, decideGuardianRequest } from "@/modules/guardianship/application/guardian-requests";
import type { ApproveOutcome, GuardianRequestDeps, GuardianRequestStore } from "@/modules/guardianship/application/guardian-request-ports";
import { CLAIM_SENT_MESSAGE, checkRequest, claimGuardianInput, decideGuardianRequestInput, type RequestFacts } from "@/modules/guardianship/domain/guardian-request";
import { buildNotice } from "@/shared/infrastructure/email/notice-email";

const SCHOOL = "22222222-2222-4222-8222-222222222222";
const REQUEST = "66666666-6666-4666-8666-666666666666";
const ME = { accountId: "11111111-1111-4111-8111-111111111111", requestIp: "1.2.3.4" };
const STAFF = { ...ME, schoolId: SCHOOL };
const FORM = { code: "demoa 9bgyh", birthDate: "10/03/2014", relationship: "mother" };

const facts = (over: Partial<RequestFacts> = {}): RequestFacts => ({
  kind: "student", cardStatus: "active", birthDate: "2014-03-10", today: "2026-11-24", isOwnCard: false, alreadyGuardian: false, liveLinks: 0, ...over,
});

describe("checkRequest", () => {
  it("accepts a student card, active or suspended, under 18, with room", () => {
    expect(checkRequest(facts())).toBe("ok");
    expect(checkRequest(facts({ cardStatus: "suspended", liveLinks: 1 }))).toBe("ok");
  });

  it("names the first rule that fails", () => {
    expect(checkRequest(facts({ kind: "employee" }))).toBe("not_a_student");
    expect(checkRequest(facts({ kind: "dependent" }))).toBe("not_a_student");
    for (const cardStatus of ["cancelled", "graduated", "dismissed"] as const) expect(checkRequest(facts({ cardStatus }))).toBe("inactive_card");
    expect(checkRequest(facts({ birthDate: "2008-11-24" }))).toBe("adult"); // the 18th birthday itself is already adult
    expect(checkRequest(facts({ birthDate: "2008-11-25" }))).toBe("ok");
    expect(checkRequest(facts({ isOwnCard: true }))).toBe("own_card");
    expect(checkRequest(facts({ alreadyGuardian: true }))).toBe("already_guardian");
    expect(checkRequest(facts({ liveLinks: 2 }))).toBe("full");
  });
});

describe("claimGuardianInput", () => {
  it("normalises the code and the birth date", () => {
    expect(claimGuardianInput.parse(FORM)).toEqual({ code: "DEMOA-9BGYH", birthDate: "2014-03-10", relationship: "mother" });
    expect(claimGuardianInput.parse({ ...FORM, code: " demoa-9bgyh ", birthDate: "2014-03-10" })).toMatchObject({ code: "DEMOA-9BGYH" });
  });

  it("refuses a malformed code, an impossible date and an unknown relationship", () => {
    const bad = claimGuardianInput.safeParse({ code: "123", birthDate: "31/02/2014", relationship: "tio" });
    expect(bad.success).toBe(false);
    expect(Object.keys(bad.error!.flatten().fieldErrors).sort()).toEqual(["birthDate", "code", "relationship"]);
  });
});

describe("decideGuardianRequestInput", () => {
  it("a refusal needs 10 to 300 characters; an approval needs none", () => {
    expect(decideGuardianRequestInput.safeParse({ requestId: REQUEST, decision: "reject", reason: "curto" }).success).toBe(false);
    expect(decideGuardianRequestInput.safeParse({ requestId: REQUEST, decision: "reject", reason: "x".repeat(301) }).success).toBe(false);
    expect(decideGuardianRequestInput.safeParse({ requestId: REQUEST, decision: "reject", reason: "Os dados não conferem." }).success).toBe(true);
    expect(decideGuardianRequestInput.safeParse({ requestId: REQUEST, decision: "approve", reason: "" }).success).toBe(true);
  });
});

function setup(over: { day?: boolean; hour?: boolean; approve?: ApproveOutcome } = {}) {
  const store = {
    submit: vi.fn(async () => undefined),
    listOwn: vi.fn(async () => []),
    cancel: vi.fn(async () => "ok" as "ok" | "not_found"),
    approve: vi.fn(async () => over.approve ?? ("ok" as ApproveOutcome)),
    reject: vi.fn(async () => "ok" as const),
  } satisfies GuardianRequestStore;
  const hit = vi.fn(async (checks: readonly RateCheck[], _options?: { failClosed?: boolean }) => {
    const day = checks[0]!.rule.bucket.endsWith("_day");
    const allowed = day ? !over.day : !over.hour;
    return { allowed, retryAfterSeconds: day ? 7200 : 600 };
  });
  const deps: GuardianRequestDeps = { store, limiter: { hit }, events: { record: vi.fn(async () => undefined) }, outbox: { deliverSoon: vi.fn() } };
  return { deps, store, hit };
}

describe("claimGuardian", () => {
  it("answers the same success whatever the store found, and spends both budgets of the account (fail closed)", async () => {
    const { deps, store, hit } = setup();
    const r = await claimGuardian(deps, ME, FORM);
    expect(r).toEqual({ success: true, data: { message: CLAIM_SENT_MESSAGE } });
    expect(store.submit).toHaveBeenCalledWith(ME, { code: "DEMOA-9BGYH", birthDate: "2014-03-10", relationship: "mother" });
    expect(hit).toHaveBeenCalledTimes(2);
    const calls = hit.mock.calls;
    expect(calls.map(([c]) => [c[0]!.rule.limit, c[0]!.rule.windowSeconds, c[0]!.key])).toEqual([
      [10, 86400, ME.accountId],
      [5, 3600, ME.accountId],
    ]);
    expect(calls.every(([, o]) => o?.failClosed === true)).toBe(true);
  });

  it("a malformed form is a field error and costs nothing", async () => {
    const { deps, store, hit } = setup();
    const r = await claimGuardian(deps, ME, { ...FORM, code: "x" });
    expect(r).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED", fields: { code: expect.any(Array) } } });
    expect(hit).not.toHaveBeenCalled();
    expect(store.submit).not.toHaveBeenCalled();
  });

  it("past the hourly limit nothing is stored and no daily-limit event is recorded", async () => {
    const { deps, store } = setup({ hour: true });
    const r = await claimGuardian(deps, ME, FORM);
    expect(r).toMatchObject({ success: false, error: { code: "RATE_LIMITED", retryAfterSeconds: 600 } });
    expect(store.submit).not.toHaveBeenCalled();
    expect(deps.events.record).toHaveBeenCalledTimes(1);
    expect(deps.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "rate_limit.guardian_claim", actorAccountId: ME.accountId }));
  });

  it("hitting the daily limit records a security event on top of the rate-limit one", async () => {
    const { deps, store } = setup({ day: true, hour: true });
    const r = await claimGuardian(deps, ME, FORM);
    expect(r).toMatchObject({ success: false, error: { code: "RATE_LIMITED", retryAfterSeconds: 7200 } });
    expect(store.submit).not.toHaveBeenCalled();
    const kinds = (deps.events.record as ReturnType<typeof vi.fn>).mock.calls.map(([e]) => (e as { kind: string }).kind);
    expect(kinds).toEqual(["rate_limit.guardian_claim", "guardian_claim.daily_limit"]);
  });
});

describe("cancelGuardianRequest", () => {
  it("passes the session account, never one from the form", async () => {
    const { deps, store } = setup();
    expect(await cancelGuardianRequest(deps, ME, { requestId: REQUEST, accountId: "other" })).toEqual({ success: true, data: { cancelled: true } });
    expect(store.cancel).toHaveBeenCalledWith(ME, REQUEST);
  });

  it("answers not found when the request is not the caller's pending one", async () => {
    const { deps, store } = setup();
    store.cancel.mockResolvedValueOnce("not_found");
    expect(await cancelGuardianRequest(deps, ME, { requestId: REQUEST })).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
  });
});

describe("decideGuardianRequest", () => {
  const approve = { requestId: REQUEST, decision: "approve", reason: "" };

  it("refuses anyone without a school", async () => {
    const { deps, store } = setup();
    expect(await decideGuardianRequest(deps, { ...STAFF, schoolId: null }, approve)).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    expect(store.approve).not.toHaveBeenCalled();
  });

  it("approves in the school of the active profile and kicks the outbox", async () => {
    const { deps, store } = setup();
    expect(await decideGuardianRequest(deps, STAFF, { ...approve, schoolId: "ignored" })).toEqual({ success: true, data: { decision: "approve" } });
    expect(store.approve).toHaveBeenCalledWith(expect.objectContaining({ schoolId: SCHOOL }), REQUEST);
    expect(deps.outbox.deliverSoon).toHaveBeenCalledOnce();
  });

  it("refusing needs the reason before anything is spent or stored", async () => {
    const { deps, store, hit } = setup();
    expect(await decideGuardianRequest(deps, STAFF, { ...approve, decision: "reject", reason: "curto" })).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED", fields: { reason: expect.any(Array) } } });
    expect(hit).not.toHaveBeenCalled();
    expect(await decideGuardianRequest(deps, STAFF, { ...approve, decision: "reject", reason: "Os dados não conferem com a ficha." })).toEqual({ success: true, data: { decision: "reject" } });
    expect(store.reject).toHaveBeenCalledWith(expect.objectContaining({ schoolId: SCHOOL }), REQUEST, "Os dados não conferem com a ficha.");
  });

  it("maps each store refusal to a typed error and sends no notice", async () => {
    const cases: [ApproveOutcome, string][] = [
      ["not_found", "NOT_FOUND"], ["already_decided", "CONFLICT"], ["own_household", "FORBIDDEN"], ["requester_unavailable", "PRECONDITION_FAILED"],
      ["full", "PRECONDITION_FAILED"], ["adult", "PRECONDITION_FAILED"], ["inactive_card", "PRECONDITION_FAILED"], ["already_guardian", "PRECONDITION_FAILED"],
    ];
    for (const [outcome, code] of cases) {
      const { deps } = setup({ approve: outcome });
      expect(await decideGuardianRequest(deps, STAFF, approve)).toMatchObject({ success: false, error: { code } });
      expect(deps.outbox.deliverSoon).not.toHaveBeenCalled();
    }
  });
});

describe("guardian request notices (D136)", () => {
  const SITE = "https://app.izcool.com.br/";
  it("approved: names the child by first name and escapes the school", () => {
    const mail = buildNotice({ kind: "guardian_request_approved", to: "a@b.co", data: { childFirstName: "Ana", schoolName: "Escola <b>X</b>", reason: "" } }, SITE)!;
    expect(mail.subject).toBe("Seu pedido para abrir a carteirinha de Ana foi aprovado");
    expect(mail.html).toContain("Escola &lt;b&gt;X&lt;/b&gt;");
    expect(mail.html).toContain('href="https://app.izcool.com.br/login"');
  });

  it("rejected: carries the reason as one escaped line", () => {
    const mail = buildNotice({ kind: "guardian_request_rejected", to: "a@b.co", data: { childFirstName: "Ana", schoolName: "Escola X", reason: "Dados\ndiferentes <i>x</i>" } }, SITE)!;
    expect(mail.subject).toBe("Seu pedido para abrir a carteirinha de Ana foi recusado");
    expect(mail.text).toContain("Motivo: Dados diferentes <i>x</i>");
    expect(mail.html).toContain("Dados diferentes &lt;i&gt;x&lt;/i&gt;");
  });

  it("sends nothing without a child name", () => {
    expect(buildNotice({ kind: "guardian_request_approved", to: "a@b.co", data: {} }, SITE)).toBeNull();
    expect(buildNotice({ kind: "guardian_request_rejected", to: "a@b.co", data: {} }, SITE)).toBeNull();
  });
});
