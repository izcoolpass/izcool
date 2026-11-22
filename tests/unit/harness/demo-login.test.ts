import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DEMO_EMAIL_DOMAIN, DEMO_PERSONAS, demoPassword } from "../../../scripts/lib/demo-login.mjs";

describe("demo login contract", () => {
  it("lists the five personas on the demo domain", () => {
    expect(DEMO_EMAIL_DOMAIN).toBe("demo.izcool.com.br");
    expect(DEMO_PERSONAS).toEqual({
      aluno: "aluno@demo.izcool.com.br",
      coordenacao: "coordenacao@demo.izcool.com.br",
      secretaria: "secretaria@demo.izcool.com.br",
      loja: "loja@demo.izcool.com.br",
      rede: "rede@demo.izcool.com.br",
    });
  });

  it("derives Dz + 32 base64url chars of HMAC-SHA256(secret, izcool-demo-login NUL email) + 9", () => {
    const secret = "s".repeat(40);
    const email = "aluno@demo.izcool.com.br";
    const mac = createHmac("sha256", Buffer.from(secret, "utf8")).update(Buffer.from(`izcool-demo-login\u0000${email}`, "utf8")).digest().toString("base64url");
    const expected = `Dz${mac.slice(0, 32)}9`;
    expect(demoPassword(secret, email)).toBe(expected);
    expect(expected).toMatch(/^Dz[A-Za-z0-9_-]{32}9$/);
  });

  it("differs per email and per secret", () => {
    const a = demoPassword("a".repeat(32), DEMO_PERSONAS.aluno);
    expect(demoPassword("a".repeat(32), DEMO_PERSONAS.loja)).not.toBe(a);
    expect(demoPassword("b".repeat(32), DEMO_PERSONAS.aluno)).not.toBe(a);
  });

  it("is built from a separate NUL, so the message is not just the email", () => {
    const withoutPrefix = createHmac("sha256", "k".repeat(32)).update("rede@demo.izcool.com.br").digest("base64url");
    expect(demoPassword("k".repeat(32), "rede@demo.izcool.com.br")).not.toBe(`Dz${withoutPrefix.slice(0, 32)}9`);
  });
});
