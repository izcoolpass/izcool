import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs module without type declarations
import { checkSqlTarget, checkSqlText } from "../../../scripts/lib/test-data-guard.mjs";

const TEST_REF = "abcdefghijklmnopqrst";
const PROD_REF = "zyxwvutsrqponmlkjihg";
const poolerUrl = (ref: string) => `postgres://postgres.${ref}:secret@aws-0-sa-east-1.pooler.supabase.com:5432/postgres`;
const apiUrl = (ref: string) => `https://${ref}.supabase.co`;

describe("test-data guard: target", () => {
  it("accepts a listed test project", () => {
    const r = checkSqlTarget({ DATABASE_URL: poolerUrl(TEST_REF), ALLOWED_TEST_PROJECT_REFS: TEST_REF, NEXT_PUBLIC_SUPABASE_URL: apiUrl(TEST_REF) });
    expect(r).toEqual({ ok: true, label: TEST_REF });
  });
  it("accepts a local database", () => {
    expect(checkSqlTarget({ DATABASE_URL: "postgres://postgres:postgres@127.0.0.1:54322/postgres" })).toMatchObject({ ok: true, label: "local" });
  });
  it("refuses a project that is not listed", () => {
    const r = checkSqlTarget({ DATABASE_URL: poolerUrl(PROD_REF), ALLOWED_TEST_PROJECT_REFS: TEST_REF, NEXT_PUBLIC_SUPABASE_URL: apiUrl(PROD_REF) });
    expect(r.ok).toBe(false);
  });
  it("refuses when the allow-list is empty or the URL is missing", () => {
    expect(checkSqlTarget({ DATABASE_URL: poolerUrl(TEST_REF) }).ok).toBe(false);
    expect(checkSqlTarget({ ALLOWED_TEST_PROJECT_REFS: TEST_REF }).ok).toBe(false);
  });
  it("refuses a ref that is only a substring match", () => {
    const r = checkSqlTarget({ DATABASE_URL: poolerUrl(TEST_REF), ALLOWED_TEST_PROJECT_REFS: TEST_REF.slice(0, 10) });
    expect(r.ok).toBe(false);
  });
  it("refuses production env even for a listed ref", () => {
    const r = checkSqlTarget({ DATABASE_URL: poolerUrl(TEST_REF), ALLOWED_TEST_PROJECT_REFS: TEST_REF, NEXT_PUBLIC_SUPABASE_URL: apiUrl(TEST_REF), APP_ENV: "production" });
    expect(r.ok).toBe(false);
  });
  it("never leaks the URL or password in the reason", () => {
    const r = checkSqlTarget({ DATABASE_URL: poolerUrl(PROD_REF), ALLOWED_TEST_PROJECT_REFS: TEST_REF });
    expect(JSON.stringify(r)).not.toContain("secret");
  });
});

describe("test-data guard: sql text", () => {
  it("accepts ordinary statements", () => {
    expect(checkSqlText("delete from app.x where id = 1 returning id").ok).toBe(true);
  });
  it.each(["", "   ", "begin; delete from app.x; commit;", "select 1;\nCOMMIT", "rollback", "savepoint a"])("refuses %j", (text) => {
    expect(checkSqlText(text).ok).toBe(false);
  });
});
