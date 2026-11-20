import { describe, expect, it } from "vitest";
import { formatCnpj, isValidCnpj, parseCnpj } from "@/shared/domain/cnpj";
import { actionsFor, inviteStoreInput, transitionFor } from "@/modules/partners/domain/invite";
import { addressLine, hoursFromForm, LOCATION_FORM_FIELDS, locationInput } from "@/modules/partners/domain/location";
import { partnerProfileInput } from "@/modules/partners/domain/profile";
import { createStaffInput, weakPinReason } from "@/modules/partners/domain/staff";

describe("CNPJ", () => {
  it("accepts a real number with or without the mask and rejects wrong check digits and repeats", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(parseCnpj("11222333000181")).toBe("11222333000181");
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCnpj("00000000000000")).toBe(false);
    expect(isValidCnpj("123")).toBe(false);
    expect(formatCnpj("11222333000181")).toBe("11.222.333/0001-81");
  });
});

describe("store profile input (US6.3)", () => {
  const base = { tradeName: "  Cantina   Nova ", legalName: "", cnpj: "", categoryId: "alimentacao", description: "", phone: "", whatsapp: "", instagram: "", website: "", avgTicket: "" };

  it("normalizes names, phones, instagram, website and the ticket", () => {
    const parsed = partnerProfileInput.parse({ ...base, phone: "(11) 91234-5678", instagram: "@cantina.nova", website: "cantina.com.br/menu", avgTicket: "R$ 1.234,50", cnpj: "11.222.333/0001-81" });
    expect(partnerProfileInput.parse({ ...base, website: "Cantina.com.br" }).website).toBe("https://cantina.com.br");
    expect(parsed).toMatchObject({
      tradeName: "Cantina Nova", legalName: null, phone: "+5511912345678", whatsapp: null, instagram: "cantina.nova",
      website: "https://cantina.com.br/menu", avgTicket: "1234.50", cnpj: "11222333000181", description: null,
    });
  });

  it("refuses links that are not https, invalid CNPJ, and tickets out of range (V24)", () => {
    const fails = (patch: Record<string, string>) => partnerProfileInput.safeParse({ ...base, ...patch }).success === false;
    expect(fails({ website: "javascript:alert(1)" })).toBe(true);
    expect(fails({ website: "http://cantina.com" })).toBe(true);
    expect(fails({ website: "data:text/html,x" })).toBe(true);
    expect(fails({ cnpj: "11.222.333/0001-82" })).toBe(true);
    expect(fails({ avgTicket: "0" })).toBe(true);
    expect(fails({ avgTicket: "100.000,01" })).toBe(true);
    expect(fails({ instagram: "com espaço" })).toBe(true);
    expect(fails({ tradeName: "x" })).toBe(true);
    expect(fails({ phone: "123" })).toBe(true);
  });

  it("strips invisible characters from the description", () => {
    expect(partnerProfileInput.parse({ ...base, description: "Pão‮quente​ " }).description).toBe("Pãoquente");
  });
});

describe("locations (US6.4)", () => {
  it("reads weekday intervals and reports half-filled or inverted ones", () => {
    const ok = hoursFromForm({ hours_mon_open: "09:00", hours_mon_close: "18:00", hours_sat_open: "", hours_sat_close: "" });
    expect(ok).toEqual({ hours: { mon: [["09:00", "18:00"]] }, errors: {} });
    const bad = hoursFromForm({ hours_tue_open: "09:00", hours_tue_close: "", hours_wed_open: "18:00", hours_wed_close: "09:00", hours_thu_open: "25:00", hours_thu_close: "26:00" });
    expect(Object.keys(bad.errors).sort()).toEqual(["hours_thu_open", "hours_tue_open", "hours_wed_close"]);
    expect(bad.hours).toEqual({});
  });

  it("validates the address fields", () => {
    const base = { label: "Centro", address: "Av. Paulista", streetNumber: "100", complement: "", neighborhood: "Bela Vista", city: "São Paulo", state: "SP", postalCode: "01310-100", isPrimary: false };
    expect(locationInput.parse(base)).toMatchObject({ postalCode: "01310100", state: "SP", streetNumber: "100", complement: null, neighborhood: "Bela Vista" });
    expect(locationInput.safeParse({ ...base, state: "XX" }).success).toBe(false);
    expect(locationInput.safeParse({ ...base, postalCode: "123" }).success).toBe(false);
    expect(locationInput.parse({ ...base, postalCode: "" }).postalCode).toBeNull();
  });

  it("asks for the street number and the neighborhood, as a Brazilian address has them", () => {
    const base = { label: "Centro", address: "Praça Gaudêncio Rincon Segovia", streetNumber: "30", complement: "", neighborhood: "Centro", city: "Pires do Rio", state: "GO", postalCode: "75200-000", isPrimary: false };
    expect(locationInput.safeParse({ ...base, streetNumber: "" }).success).toBe(false);
    expect(locationInput.safeParse({ ...base, neighborhood: " " }).success).toBe(false);
    expect(locationInput.safeParse({ ...base, streetNumber: "1".repeat(11) }).success).toBe(false);
    expect(locationInput.safeParse({ ...base, complement: "x".repeat(61) }).success).toBe(false);
  });

  it("accepts S/N in any case, a lettered number and a complement; the complement is optional", () => {
    const base = { label: "Centro", address: "Rodovia GO-139", streetNumber: "sn", complement: "  Sala 2 ", neighborhood: "Zona Rural", city: "Pires do Rio", state: "GO", postalCode: "", isPrimary: false };
    expect(locationInput.parse(base)).toMatchObject({ streetNumber: "S/N", complement: "Sala 2" });
    expect(locationInput.parse({ ...base, streetNumber: "s/n" }).streetNumber).toBe("S/N");
    expect(locationInput.parse({ ...base, streetNumber: "30-A", complement: "" })).toMatchObject({ streetNumber: "30-A", complement: null });
  });

  it("reads every field of the schema from the form: a field added to the schema cannot be dropped by the server action", () => {
    for (const key of Object.keys(locationInput.shape)) expect(LOCATION_FORM_FIELDS, key).toContain(key);
    for (const key of ["locationId", "streetNumber", "neighborhood", "complement"]) expect(LOCATION_FORM_FIELDS, key).toContain(key);
  });

  it("answers a field that never arrived in Portuguese, never with zod's English", () => {
    const result = locationInput.safeParse({});
    expect(result.success).toBe(false);
    const messages = result.success ? [] : result.error.issues.map((i) => i.message);
    expect(messages.length).toBeGreaterThan(0);
    for (const message of messages) expect(message, message).not.toMatch(/invalid input|expected string|received undefined/i);
  });

  it("writes an address on one line the way it is posted, and survives old rows without número or bairro", () => {
    const full = { address: "Praça Gaudêncio Rincon Segovia", streetNumber: "30", complement: "Sala 2", neighborhood: "Centro", city: "Pires do Rio", state: "GO" };
    expect(addressLine(full)).toBe("Praça Gaudêncio Rincon Segovia, 30 - Sala 2 — Centro, Pires do Rio/GO");
    expect(addressLine({ ...full, complement: null })).toBe("Praça Gaudêncio Rincon Segovia, 30 — Centro, Pires do Rio/GO");
    expect(addressLine({ address: "Av. Paulista, 100", city: "São Paulo", state: "SP" })).toBe("Av. Paulista, 100 — São Paulo/SP");
  });
});

describe("attendant PIN (US6.5, V11)", () => {
  it("refuses repeats, runs and the usual choices; accepts others", () => {
    for (const pin of ["1111", "0000", "1234", "4321", "9876", "1212", "2580"]) expect(weakPinReason(pin), pin).not.toBeNull();
    for (const pin of ["abcd", "123", "12345", ""]) expect(weakPinReason(pin), pin).toBe("O PIN tem 4 números.");
    for (const pin of ["4827", "7391", "0519"]) expect(weakPinReason(pin), pin).toBeNull();
  });

  it("a new attendant needs a clean name, a strong PIN and optionally one address", () => {
    const parsed = createStaffInput.safeParse({ displayName: " Ana  Lima ", locationId: "", pin: "4827" });
    expect(parsed.success && parsed.data).toEqual({ displayName: "Ana Lima", locationId: null, pin: "4827" });
    expect(createStaffInput.safeParse({ displayName: "Ana", locationId: "", pin: "1234" }).success).toBe(false);
    expect(createStaffInput.safeParse({ displayName: "A", locationId: "", pin: "4827" }).success).toBe(false);
    expect(createStaffInput.safeParse({ displayName: "Ana", locationId: "nao-uuid", pin: "4827" }).success).toBe(false);
  });
});

describe("inviting a store (US6.1)", () => {
  it("needs a name, a valid e-mail (lower-cased) and a category", () => {
    const parsed = inviteStoreInput.safeParse({ tradeName: " Cantina Nova ", ownerEmail: " Dono@Loja.COM ", categoryId: "alimentacao" });
    expect(parsed.success && parsed.data).toEqual({ tradeName: "Cantina Nova", ownerEmail: "dono@loja.com", categoryId: "alimentacao" });
    expect(inviteStoreInput.safeParse({ tradeName: "Cantina", ownerEmail: "sem-arroba", categoryId: "alimentacao" }).success).toBe(false);
    expect(inviteStoreInput.safeParse({ tradeName: "Cantina", ownerEmail: "a@b.co", categoryId: "" }).success).toBe(false);
  });
});

describe("parceria transitions (US6.2)", () => {
  it("mirrors the database guard: the store accepts or pauses, the school pauses, resumes and ends", () => {
    expect(transitionFor("partner", "pending", "accept")).toBe("active");
    expect(transitionFor("school", "pending", "accept")).toBeNull();
    expect(transitionFor("partner", "active", "accept")).toBeNull();
    expect(transitionFor("partner", "active", "pause")).toBe("paused");
    expect(transitionFor("school", "active", "pause")).toBe("paused");
    expect(transitionFor("school", "paused", "resume")).toBe("active");
    expect(transitionFor("partner", "paused", "resume")).toBeNull();
    expect(transitionFor("school", "pending", "end")).toBe("ended");
    expect(transitionFor("school", "ended", "end")).toBeNull();
    expect(transitionFor("partner", "active", "end")).toBeNull();
    expect(actionsFor("partner", "pending")).toEqual(["accept"]);
    expect(actionsFor("school", "paused")).toEqual(["resume", "end"]);
    expect(actionsFor("school", "ended")).toEqual([]);
  });
});
