import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs module without type declarations
import { checkDemoMarker, checkDemoRef, checkDemoSecret, checkResetConfirm, decideWipe, DEMO_RESET_PHRASE, isDemoEmail, NOT_DEMO_EMAIL_SQL } from "../../../scripts/lib/demo-guard.mjs";
import { checkTestTarget } from "../../../scripts/lib/db-target.mjs";

const DEMO = "abcdefghijklmnopqrst";
const OTHER = "zyxwvutsrqponmlkjihg";
const session = (ref: string) => `postgresql://postgres.${ref}:pw@aws-0-sa-east-1.pooler.supabase.com:5432/postgres`;
const env = (over: Record<string, string | undefined> = {}) => ({
  APP_ENV: "test",
  DATABASE_URL: session(DEMO),
  NEXT_PUBLIC_SUPABASE_URL: `https://${DEMO}.supabase.co`,
  ALLOWED_TEST_PROJECT_REFS: DEMO,
  DEMO_PROJECT_REF: DEMO,
  ...over,
});

describe("demo target guard", () => {
  it("accepts a matching demo project (and the generic test guard agrees)", () => {
    expect(checkDemoRef(env())).toEqual({ ok: true, ref: DEMO });
    expect(checkTestTarget(env()).ok).toBe(true);
  });

  it("requires DEMO_PROJECT_REF", () => {
    expect(checkDemoRef(env({ DEMO_PROJECT_REF: undefined })).ok).toBe(false);
    expect(checkDemoRef(env({ DEMO_PROJECT_REF: "" })).ok).toBe(false);
    expect(checkDemoRef(env({ DEMO_PROJECT_REF: "short" })).ok).toBe(false);
  });

  it("refuses when a database URL belongs to another project", () => {
    expect(checkDemoRef(env({ DATABASE_URL: session(OTHER) })).ok).toBe(false);
    expect(checkDemoRef(env({ DIRECT_DATABASE_URL: `postgresql://postgres:pw@db.${OTHER}.supabase.co:5432/postgres` })).ok).toBe(false);
  });

  it("refuses when the Supabase API URL belongs to another project or is missing", () => {
    expect(checkDemoRef(env({ NEXT_PUBLIC_SUPABASE_URL: `https://${OTHER}.supabase.co` })).ok).toBe(false);
    expect(checkDemoRef(env({ NEXT_PUBLIC_SUPABASE_URL: undefined })).ok).toBe(false);
  });

  it("refuses a local database and a missing URL", () => {
    expect(checkDemoRef(env({ DATABASE_URL: "postgres://postgres:postgres@127.0.0.1:54322/postgres" })).ok).toBe(false);
    expect(checkDemoRef(env({ DATABASE_URL: undefined })).ok).toBe(false);
  });

  it("matches the ref exactly, never as a substring", () => {
    expect(checkDemoRef(env({ DEMO_PROJECT_REF: DEMO.slice(0, 19) })).ok).toBe(false);
  });

  it("never passes when the environment is production (the generic guard refuses)", () => {
    expect(checkTestTarget(env({ APP_ENV: "production" })).ok).toBe(false);
    expect(checkTestTarget(env({ VERCEL_ENV: "production" })).ok).toBe(false);
  });
});

describe("demo reset confirmation and secret", () => {
  it("needs the exact phrase", () => {
    expect(DEMO_RESET_PHRASE).toBe("apagar-dados-da-demo");
    expect(checkResetConfirm({ DEMO_RESET_CONFIRM: "apagar-dados-da-demo" }).ok).toBe(true);
    expect(checkResetConfirm({ DEMO_RESET_CONFIRM: "sim" }).ok).toBe(false);
    expect(checkResetConfirm({}).ok).toBe(false);
  });

  it("needs a login secret of at least 32 characters", () => {
    expect(checkDemoSecret({ DEMO_LOGIN_SECRET: "x".repeat(32) }).ok).toBe(true);
    expect(checkDemoSecret({ DEMO_LOGIN_SECRET: "x".repeat(31) }).ok).toBe(false);
    expect(checkDemoSecret({}).ok).toBe(false);
  });
});

describe("demo data guard", () => {
  it("recognizes demo addresses only", () => {
    expect(isDemoEmail("aluno@demo.izcool.com.br")).toBe(true);
    expect(isDemoEmail("ALUNO@DEMO.IZCOOL.COM.BR")).toBe(true);
    expect(isDemoEmail("aluno@izcool.com.br")).toBe(false);
    expect(isDemoEmail("aluno@demo.izcool.com.br.evil.com")).toBe(false);
    expect(isDemoEmail("x@notdemo.izcool.com.br")).toBe(false);
    expect(isDemoEmail(null)).toBe(false);
  });

  it("allows an empty database and refuses any real account", () => {
    expect(decideWipe(0)).toEqual({ ok: true });
    const refused = decideWipe(3);
    expect(refused.ok).toBe(false);
    expect(refused.reason).toContain("real accounts");
  });

  it("refuses when the count is unusable", () => {
    expect(decideWipe(Number.NaN).ok).toBe(false);
    expect(decideWipe(-1).ok).toBe(false);
    expect(decideWipe(undefined as unknown as number).ok).toBe(false);
  });

  it("counts null and foreign emails in SQL", () => {
    expect(NOT_DEMO_EMAIL_SQL).toContain("email is null");
    expect(NOT_DEMO_EMAIL_SQL).toContain("not like '%@demo.izcool.com.br'");
  });
});

describe("checkDemoMarker", () => {
  it("allows only the exact database comment", () => {
    expect(checkDemoMarker("izcool-demo")).toEqual({ ok: true });
    for (const bad of [null, undefined, "", "izcool-demo ", "Izcool-Demo", "izcool-live"]) {
      const r = checkDemoMarker(bad);
      expect(r.ok).toBe(false);
      expect(r.reason).toContain("comment on database postgres is 'izcool-demo'");
    }
  });
});
