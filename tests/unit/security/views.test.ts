import { describe, expect, it, vi } from "vitest";
import { PAGE_SIZE, parseAuditFilters, parseSecurityFilters, periodWindow, securityQuery } from "@/modules/security/domain/filters";
import { actionLabel, kindLabel } from "@/modules/security/domain/labels";
import type { SecurityEventRow } from "@/modules/security/application/read-models";
import { listAuditLogs, listSecurityEvents, securityEventDetail, securitySummary, type SecurityReads } from "@/modules/security/application/views";

const ID = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const admin = { accountId: ID, isSuperAdmin: true };
const other = { accountId: ID, isSuperAdmin: false };

const event = (n: number): SecurityEventRow => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  firstSeenAt: "2026-11-21T10:00:00.000Z",
  lastSeenAt: "2026-11-21T10:00:00.000Z",
  kind: "app.error",
  severity: "warning",
  statusCode: 500,
  method: "GET",
  path: "/x",
  occurrences: 1,
  digest: null,
  actor: null,
  schoolName: null,
  partnerName: null,
});

function reads(overrides: Partial<SecurityReads> = {}): SecurityReads {
  return {
    events: vi.fn(async () => []),
    event: vi.fn(async () => null),
    audit: vi.fn(async () => []),
    options: vi.fn(async () => ({ schools: [], partners: [] })),
    summary: vi.fn(async () => ({ errors24h: 2, critical7d: 1 })),
    ...overrides,
  };
}

describe("security views: access", () => {
  it("answers FORBIDDEN to anyone but the super admin, without touching the database", async () => {
    const r = reads();
    for (const result of [await listSecurityEvents(r, other, {}), await listAuditLogs(r, other, {}), await securityEventDetail(r, other, ID), await securitySummary(r, other)]) {
      expect(result).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    }
    expect(r.events).not.toHaveBeenCalled();
    expect(r.audit).not.toHaveBeenCalled();
    expect(r.event).not.toHaveBeenCalled();
    expect(r.summary).not.toHaveBeenCalled();
    expect(r.options).not.toHaveBeenCalled();
  });

  it("detail: malformed id or missing row is NOT_FOUND", async () => {
    expect(await securityEventDetail(reads(), admin, "nope")).toMatchObject({ error: { code: "NOT_FOUND" } });
    expect(await securityEventDetail(reads(), admin, ID)).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});

describe("security views: pagination", () => {
  it("asks for one extra row and hands the last shown id back as the cursor", async () => {
    const many = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => event(i + 1));
    const r = reads({ events: vi.fn(async () => many) });
    const result = await listSecurityEvents(r, admin, {});
    expect(r.events).toHaveBeenCalledWith(expect.anything(), PAGE_SIZE + 1);
    if (!result.success) throw new Error("expected success");
    expect(result.data.rows).toHaveLength(PAGE_SIZE);
    expect(result.data.nextCursor).toBe(many[PAGE_SIZE - 1]!.id);
  });

  it("no cursor on the last page", async () => {
    const result = await listSecurityEvents(reads({ events: vi.fn(async () => [event(1)]) }), admin, {});
    expect(result).toMatchObject({ success: true, data: { nextCursor: null } });
  });
});

describe("filter parsing", () => {
  it("defaults: events 7 days, audit 30 days, nothing else", () => {
    expect(parseSecurityFilters({})).toMatchObject({ period: "7d", severity: null, kind: null, code: null, cursor: null });
    expect(parseAuditFilters({})).toMatchObject({ period: "30d", action: null, entity: null });
  });

  it("keeps valid values and drops invalid ones instead of failing", () => {
    const f = parseSecurityFilters({ severity: "critical", kind: "app.error", account: "a@b.co", school: ID, partner: "x", code: "123456", cursor: "bad" });
    expect(f).toMatchObject({ severity: "critical", kind: "app.error", accountEmail: "a@b.co", schoolId: ID, partnerId: null, code: "123456", cursor: null });
    expect(parseSecurityFilters({ severity: "fatal", kind: "A B;drop", code: "a b" })).toMatchObject({ severity: null, kind: null, code: null });
  });

  it("takes the first value of a repeated param", () => {
    expect(parseSecurityFilters({ severity: ["warning", "critical"] }).severity).toBe("warning");
  });

  it("custom dates: validated, swapped when reversed, implied by from/to", () => {
    expect(parseSecurityFilters({ from: "2026-11-10", to: "2026-11-01" })).toMatchObject({ period: "custom", from: "2026-11-01", to: "2026-11-10" });
    expect(parseSecurityFilters({ period: "custom", from: "2026-02-31" })).toMatchObject({ period: "custom", from: null, to: null });
    expect(periodWindow(parseSecurityFilters({ from: "2026-11-01" }))).toEqual({ sinceHours: null, fromDate: "2026-11-01", toDate: null });
    expect(periodWindow({ period: "24h", from: null, to: null })).toEqual({ sinceHours: 24, fromDate: null, toDate: null });
    expect(periodWindow({ period: "all", from: null, to: null })).toEqual({ sinceHours: null, fromDate: null, toDate: null });
  });

  it("audit cursor is a numeric seq", () => {
    expect(parseAuditFilters({ cursor: "123" }).cursor).toBe("123");
    expect(parseAuditFilters({ cursor: "1; drop" }).cursor).toBeNull();
  });

  it("round-trips through the query string used by Carregar mais", () => {
    const f = parseSecurityFilters({ kind: "auth", account: "a@b.co" });
    expect(securityQuery(f, ID)).toBe(`?kind=auth&period=7d&account=a%40b.co&cursor=${ID}`);
  });
});

describe("labels", () => {
  it("maps known kinds and falls back to the raw kind", () => {
    expect(kindLabel("app.error")).toBe("Erro do servidor");
    expect(kindLabel("auth.login_failed")).toBe("Login recusado");
    expect(kindLabel("zzz.unknown")).toBe("zzz.unknown");
  });

  it("maps known actions, readable support.* and raw fallback", () => {
    expect(actionLabel("school.coordinator_email")).toBe("E-mail do coordenador corrigido");
    expect(actionLabel("account.email_change")).toBe("E-mail de login alterado");
    expect(actionLabel("account.password_change")).toBe("Senha alterada");
    expect(actionLabel("support.reset_password")).toBe("Suporte: reset password");
    expect(actionLabel("other.thing")).toBe("other.thing");
    expect(actionLabel("legal_document.published")).toBe("Documento legal publicado");
    expect(actionLabel("legal_document.schedule_cancelled")).toBe("Agendamento de documento cancelado");
    expect(actionLabel("consent.accepted")).toBe("Documentos aceitos");
  });
});
