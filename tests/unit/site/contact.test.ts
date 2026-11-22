import { describe, expect, it, vi } from "vitest";
import { CONTACT_RATE, sendContact, type ContactDeps, type RawContact } from "@/modules/site/application/contact";
import { buildNotice, noticePayload } from "@/shared/infrastructure/email/notice-email";

const VALID: RawContact = {
  name: "Maria Souza",
  school: "Colégio Aurora",
  city: "Campinas, SP",
  email: "  Maria@Aurora.com.br ",
  whatsapp: "(19) 99999-1234",
  message: "Temos 400 alunos.\nQueremos ver a demonstração.",
  consent: true,
  website: "",
};

function fakeDeps(overrides: Partial<ContactDeps> = {}) {
  const deps: ContactDeps = {
    limiter: { hit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })) },
    events: { record: vi.fn(async () => undefined) } as unknown as ContactDeps["events"],
    queue: vi.fn(async () => true),
    demo: false,
    ...overrides,
  };
  return deps;
}

const fieldsOf = (result: Awaited<ReturnType<typeof sendContact>>) => (result.success ? {} : (result.error.fields ?? {}));

describe("sendContact (D124)", () => {
  it("queues one mail to the team with the visitor as reply-to, normalised", async () => {
    const deps = fakeDeps();
    const result = await sendContact(deps, VALID, { ip: "203.0.113.9" });
    expect(result).toEqual({ success: true, data: { sent: true } });
    const notice = vi.mocked(deps.queue).mock.calls[0]![0];
    expect(notice.payload).toMatchObject({ kind: "site_contact", to: "contato@izcool.com.br", replyTo: "maria@aurora.com.br" });
    expect(notice.payload.data).toMatchObject({ email: "maria@aurora.com.br", whatsapp: "19999991234", school: "Colégio Aurora" });
    expect(noticePayload.safeParse(notice.payload).success).toBe(true);
  });

  it("rate-limits per address, per e-mail and globally, before anything is queued", async () => {
    const deps = fakeDeps();
    await sendContact(deps, VALID, { ip: "203.0.113.9" });
    const checks = vi.mocked(deps.limiter.hit).mock.calls[0]![0];
    expect(checks.map((c) => c.rule)).toEqual([CONTACT_RATE.ip, CONTACT_RATE.email, CONTACT_RATE.global]);
    expect(checks[0]!.key).toBe("203.0.113.9");
    expect(checks[1]!.key).toBe("maria@aurora.com.br");
  });

  it("skips the address limit when there is no trusted address, keeping the other two", async () => {
    const deps = fakeDeps();
    await sendContact(deps, VALID, { ip: null });
    expect(vi.mocked(deps.limiter.hit).mock.calls[0]![0].map((c) => c.rule)).toEqual([CONTACT_RATE.email, CONTACT_RATE.global]);
  });

  it("refuses with RATE_LIMITED, records an event without personal data and queues nothing", async () => {
    const deps = fakeDeps({ limiter: { hit: vi.fn(async () => ({ allowed: false, retryAfterSeconds: 1200 })) } });
    const result = await sendContact(deps, VALID, { ip: "203.0.113.9" });
    expect(result.success).toBe(false);
    expect(result.success ? null : result.error).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 1200 });
    expect(deps.queue).not.toHaveBeenCalled();
    const event = JSON.stringify(vi.mocked(deps.events.record).mock.calls);
    for (const secret of ["Maria", "Aurora", "99999", "maria@"]) expect(event).not.toContain(secret);
  });

  it("validates every field in pt-BR and queues nothing", async () => {
    const deps = fakeDeps();
    const result = await sendContact(deps, { ...VALID, name: "", school: " ", city: "", email: "nao-e-email", whatsapp: "123", consent: false }, { ip: null });
    expect(Object.keys(fieldsOf(result)).sort()).toEqual(["city", "consent", "email", "name", "school", "whatsapp"]);
    expect(fieldsOf(result).email).toEqual(["Informe um e-mail válido."]);
    expect(deps.queue).not.toHaveBeenCalled();
    expect(deps.limiter.hit).not.toHaveBeenCalled();
  });

  it("accepts the WhatsApp with or without country code and the message as optional", async () => {
    for (const whatsapp of ["+55 (11) 98888-7777", "11 3333-4444", "5511988887777"]) {
      expect((await sendContact(fakeDeps(), { ...VALID, whatsapp, message: "" }, { ip: null })).success, whatsapp).toBe(true);
    }
    expect(fieldsOf(await sendContact(fakeDeps(), { ...VALID, whatsapp: "99999-1234" }, { ip: null })).whatsapp).toBeDefined();
  });

  it("caps the message and the other texts", async () => {
    expect(fieldsOf(await sendContact(fakeDeps(), { ...VALID, message: "x".repeat(1001) }, { ip: null })).message).toBeDefined();
    expect(fieldsOf(await sendContact(fakeDeps(), { ...VALID, name: "x".repeat(101) }, { ip: null })).name).toBeDefined();
  });

  it("tells a bot that filled the honeypot that it worked, and does nothing", async () => {
    const deps = fakeDeps();
    expect(await sendContact(deps, { ...VALID, website: "http://spam.example" }, { ip: "203.0.113.9" })).toEqual({ success: true, data: { sent: true } });
    expect(deps.queue).not.toHaveBeenCalled();
    expect(deps.limiter.hit).not.toHaveBeenCalled();
  });

  it("sends nothing from the demo deployment (D121)", async () => {
    const deps = fakeDeps({ demo: true });
    const result = await sendContact(deps, VALID, { ip: null });
    expect(result.success ? null : result.error.code).toBe("UNAVAILABLE");
    expect(deps.queue).not.toHaveBeenCalled();
  });
});

describe("site_contact notice", () => {
  const payload = { kind: "site_contact" as const, to: "contato@izcool.com.br", replyTo: "maria@aurora.com.br", data: { name: "Maria", school: "Colégio <b>Aurora</b>", city: "Campinas", email: "maria@aurora.com.br", whatsapp: "19999991234", message: "Linha 1\n\nLinha 2" } };

  it("builds a pt-BR mail with every value escaped and the message line by line", () => {
    const mail = buildNotice(payload, "https://app.izcool.com.br")!;
    expect(mail.subject).toBe("[Izcool pass] Contato pelo site: Colégio <b>Aurora</b>");
    expect(mail.html).toContain("Colégio &lt;b&gt;Aurora&lt;/b&gt;");
    expect(mail.html).not.toContain("<b>Aurora</b>");
    expect(mail.text).toContain("Mensagem:\n\nLinha 1\n\nLinha 2");
  });

  it("keeps a line break out of the subject", () => {
    const mail = buildNotice({ ...payload, data: { ...payload.data, school: "Escola\r\nBcc: x@y.z" } }, "https://app.izcool.com.br")!;
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });

  it("refuses a notice without school or e-mail, and a bad reply-to", () => {
    expect(buildNotice({ ...payload, data: { ...payload.data, school: "" } }, "https://app.izcool.com.br")).toBeNull();
    expect(noticePayload.safeParse({ ...payload, replyTo: "x" }).success).toBe(false);
  });
});
