import { describe, expect, it } from "vitest";
import { DEMO_PERSONAS as SCRIPT_PERSONAS, demoPassword as scriptPassword } from "../../../scripts/lib/demo-login.mjs";
import { demoPassword as appPassword } from "@/shared/infrastructure/crypto/demo-login";
import { DEMO_PERSONAS as APP_PERSONAS } from "@/shared/domain/demo";

// D121: the nightly seed sets each persona's password and the app derives it again to sign in.
// If the two implementations drift, every demo button fails, so they are compared here.
describe("demo login parity (app ↔ seed script)", () => {
  const secret = "parity-secret-0123456789abcdefghijklmnop";

  it("derives the same password for every persona", () => {
    const emails = Object.values(SCRIPT_PERSONAS) as string[];
    expect(emails.length).toBe(5);
    for (const email of emails) expect(appPassword(secret, email)).toBe(scriptPassword(secret, email));
  });

  it("uses the same persona e-mails", () => {
    const appEmails = APP_PERSONAS.map((p) => p.email);
    expect(new Set(appEmails)).toEqual(new Set(Object.values(SCRIPT_PERSONAS)));
  });
});
