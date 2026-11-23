import { describe, expect, it } from "vitest";
import type { PartnerEditDeps } from "@/modules/partners/application/edit-ports";
import { adminEditPartner } from "@/modules/partners/application/partner-edit";
import { partnerEditInput, planPartnerEdit, toPartnerEditEntry, type EditablePartner } from "@/modules/partners/domain/partner-edit";

const ID = "22222222-2222-4222-8222-222222222222";
const current: EditablePartner = {
  tradeName: "Padaria", legalName: null, cnpj: "11222333000181", categoryId: "alimentacao", description: null, phone: null, whatsapp: null,
  instagram: null, website: null, avgTicket: "50.00",
};
const names = { alimentacao: "Alimentação", saude: "Saúde" };
const form = { partnerId: ID, tradeName: "Padaria", legalName: "", cnpj: "11.222.333/0001-81", categoryId: "alimentacao", description: "", phone: "", whatsapp: "", instagram: "", website: "", avgTicket: "50,00", reason: "Dados do contrato" };
const patch = (over: Record<string, string> = {}) => partnerEditInput.parse({ ...form, ...over });

describe("planPartnerEdit", () => {
  it("nothing changed", () => {
    expect(planPartnerEdit(current, patch(), names)).toEqual({ ok: false, reason: "nothing_changed" });
  });

  it("business data old to new, category by name, phone numbers only as changed", () => {
    const plan = planPartnerEdit(current, patch({ tradeName: "Padaria Nova", categoryId: "saude", phone: "(81) 3333-4444", website: "padaria.com.br", avgTicket: "62,50" }), names);
    if (!plan.ok) throw new Error("expected a plan");
    expect(Object.keys(plan.changes).sort()).toEqual(["avgTicket", "categoryId", "phone", "tradeName", "website"]);
    expect(plan.before).toMatchObject({ trade_name: "Padaria", category: "Alimentação", phone: null, avg_ticket: "50.00" });
    expect(plan.after).toMatchObject({ trade_name: "Padaria Nova", category: "Saúde", phone: "changed", website: "https://padaria.com.br", avg_ticket: "62.50" });
    expect(JSON.stringify([plan.before, plan.after])).not.toContain("33334444");
  });

  it("a CNPJ is corrected, not cleared; an unknown category is refused", () => {
    expect(planPartnerEdit(current, patch({ cnpj: "11.444.777/0001-61" }), names)).toMatchObject({ ok: true, after: { cnpj: "11444777000161" } });
    expect(planPartnerEdit(current, patch({ cnpj: "" }), names)).toMatchObject({ ok: false, fields: { cnpj: [expect.any(String)] } });
    expect(planPartnerEdit(current, patch({ categoryId: "ghost" }), names)).toMatchObject({ ok: false, fields: { categoryId: [expect.any(String)] } });
  });
});

describe("partnerEditInput", () => {
  it("validates check digits, https only and the reason length", () => {
    expect(partnerEditInput.safeParse({ ...form, cnpj: "11.222.333/0001-82" }).success).toBe(false);
    expect(partnerEditInput.safeParse({ ...form, website: "http://loja.com.br" }).success).toBe(false);
    expect(partnerEditInput.safeParse({ ...form, reason: "curto" }).success).toBe(false);
    expect(partnerEditInput.safeParse(form).success).toBe(true);
  });
});

describe("adminEditPartner", () => {
  const actor = { accountId: "11111111-1111-4111-8111-111111111111", requestIp: null, isSuperAdmin: true };
  const deps = (outcome: Awaited<ReturnType<PartnerEditDeps["edits"]["edit"]>>): PartnerEditDeps => ({
    edits: { edit: async (_r, decide) => (typeof outcome === "string" ? outcome : (decide(current, names), outcome)), history: async () => [] },
  });

  it("only the super admin", async () => {
    expect(await adminEditPartner(deps({ changed: [] }), { ...actor, isSuperAdmin: false }, form)).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
  });

  it("maps the answers of the store", async () => {
    expect(await adminEditPartner(deps({ refusal: { ok: false, reason: "nothing_changed" } }), actor, form)).toMatchObject({ success: false, error: { code: "PRECONDITION_FAILED", message: "Nada mudou." } });
    expect(await adminEditPartner(deps({ conflict: { cnpj: ["x"] } }), actor, form)).toMatchObject({ success: false, error: { code: "CONFLICT", fields: { cnpj: ["x"] } } });
    expect(await adminEditPartner(deps("not_found"), actor, form)).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
    expect(await adminEditPartner(deps({ changed: ["trade_name"] }), actor, form)).toEqual({ success: true, data: { changed: ["trade_name"] } });
  });
});

describe("toPartnerEditEntry", () => {
  it("reads a status change with its label and a ticket as money", () => {
    expect(toPartnerEditEntry({ id: "e", at: "2026-11-23 11:00:00+00", action: "partner.status", actorName: "Equipe", reason: "Reclamações", before: { status: "active" }, after: { status: "paused" } }).changes)
      .toEqual([{ label: "Situação", before: "Ativa", after: "Pausada" }]);
    const edit = toPartnerEditEntry({ id: "e", at: "2026-11-23 11:00:00+00", action: "support.partner_update", actorName: "Equipe", reason: "Motivo longo", before: { avg_ticket: "50.00", phone: null }, after: { avg_ticket: "62.50", phone: "changed" } });
    expect(edit.changes[0]?.after).toMatch(/62,50/);
    expect(edit.changes[1]).toEqual({ label: "Telefone", before: null, after: "alterado" });
  });
});
