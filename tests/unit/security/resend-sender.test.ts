import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let env: Record<string, string | undefined> = {};
vi.mock("@/shared/infrastructure/env", () => ({ serverEnv: () => env }));

const { deliverNotice } = await import("@/shared/infrastructure/email/resend-sender");

const alert = { kind: "alert", to: "ops@example.com", data: { kind: "app.error", severity: "warning", path: "/x", message: "m", digest: "d" } };

beforeEach(() => {
  env = { RESEND_API_KEY: "re_test", EMAIL_FROM: "izcool pass <nao-responda@izcool.com.br>", NEXT_PUBLIC_SITE_URL: "https://app.izcool.com.br" };
});
afterEach(() => vi.unstubAllGlobals());

describe("deliverNotice", () => {
  it("fails with a clear reason when RESEND_API_KEY is missing, without calling the network", async () => {
    env.RESEND_API_KEY = undefined;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await deliverNotice(alert, 41)).toEqual({ kind: "failed", error: "Envio de avisos não configurado (RESEND_API_KEY).", code: "not_configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the JSON the Resend API expects and settles 2xx as sent", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await deliverNotice(alert, 41)).toEqual({ kind: "sent" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_test");
    const body = JSON.parse(String(init.body));
    expect(Object.keys(body).sort()).toEqual(["from", "html", "subject", "text", "to"]);
    expect(body.to).toBe("ops@example.com");
  });

  it("D124: sends reply_to only when the notice carries one", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const contact = { kind: "site_contact", to: "contato@izcool.com.br", replyTo: "maria@escola.com.br", data: { name: "Maria", school: "Escola", city: "Cidade", email: "maria@escola.com.br", whatsapp: "11999990000", message: "" } };
    await deliverNotice(contact, 50);
    await deliverNotice(alert, 51);
    const bodies = fetchMock.mock.calls.map((c) => JSON.parse(String(((c as unknown) as [string, RequestInit])[1].body)));
    expect(bodies[0].reply_to).toBe("maria@escola.com.br");
    expect(bodies[1]).not.toHaveProperty("reply_to");
  });

  it("sends Idempotency-Key outbox-<row id>, so a retry of the same row is one mail", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await deliverNotice(alert, 41);
    await deliverNotice(alert, 42);
    const keys = fetchMock.mock.calls.map((c) => ((c as unknown as [string, RequestInit])[1].headers as Record<string, string>)["Idempotency-Key"]);
    expect(keys).toEqual(["outbox-41", "outbox-42"]);
  });

  it("passes a recipient list through as an array", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await deliverNotice({ ...alert, to: ["a@example.com", "b@example.com"] }, 41);
    const body = JSON.parse(String(((fetchMock.mock.calls[0] as unknown) as [string, RequestInit])[1].body));
    expect(body.to).toEqual(["a@example.com", "b@example.com"]);
  });

  it("429 and network errors retry; other 4xx fail", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 429 })));
    expect((await deliverNotice(alert, 41)).kind).toBe("retry");
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("down");
    }));
    expect((await deliverNotice(alert, 41)).kind).toBe("retry");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 422 })));
    expect((await deliverNotice(alert, 41)).kind).toBe("failed");
  });

  it("an invalid payload fails", async () => {
    expect(await deliverNotice({ kind: "alert" }, 41)).toEqual({ kind: "failed", error: "payload inválido" });
  });
});
