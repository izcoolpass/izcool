import { describe, expect, it } from "vitest";
import { checkTestTarget, parseDbTarget, parseRefList, supabaseUrlRef } from "../../../scripts/lib/db-target.mjs";

const TEST_REF = "abcdefghijklmnopqrst";
const OTHER_REF = "zyxwvutsrqponmlkjihg";
const direct = (ref: string) => `postgresql://postgres:pw@db.${ref}.supabase.co:5432/postgres`;
const pooler = (ref: string) => `postgresql://postgres.${ref}:pw@aws-0-sa-east-1.pooler.supabase.com:6543/postgres`;
const LOCAL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const remote = {
  DATABASE_URL: pooler(TEST_REF),
  DIRECT_DATABASE_URL: direct(TEST_REF),
  ALLOWED_TEST_PROJECT_REFS: `${TEST_REF}`,
  NEXT_PUBLIC_SUPABASE_URL: `https://${TEST_REF}.supabase.co`,
  APP_ENV: "local",
};

describe("parseDbTarget", () => {
  it("reads the ref from the direct host and from the pooler username", () => {
    expect(parseDbTarget(direct(TEST_REF))).toEqual({ hostname: `db.${TEST_REF}.supabase.co`, ref: TEST_REF, isLocal: false });
    expect(parseDbTarget(pooler(TEST_REF))?.ref).toBe(TEST_REF);
  });

  it.each([LOCAL, "postgres://postgres@localhost/postgres", "postgres://postgres@supabase_db_unipass:5432/postgres"])(
    "treats %s as local",
    (url) => {
      expect(parseDbTarget(url)).toMatchObject({ isLocal: true, ref: null });
    },
  );

  it("never matches a ref as a substring", () => {
    expect(parseDbTarget(`postgresql://postgres:pw@db.${TEST_REF}x.supabase.co/postgres`)?.ref).toBeNull();
    expect(parseDbTarget(`postgresql://postgres:pw@db.${TEST_REF}.supabase.co.evil.example/postgres`)?.ref).toBeNull();
    expect(parseDbTarget(`postgresql://postgres.${TEST_REF}:pw@evil.example/${TEST_REF}`)?.isLocal).toBe(false);
    expect(parseDbTarget(`postgresql://u:pw@evil.example/postgres?x=@127.0.0.1:5432/`)?.isLocal).toBe(false);
  });

  it("returns null for a missing or unparseable URL", () => {
    expect(parseDbTarget(undefined)).toBeNull();
    expect(parseDbTarget("not a url")).toBeNull();
  });
});

describe("supabaseUrlRef / parseRefList", () => {
  it("extracts only an exact https project URL", () => {
    expect(supabaseUrlRef(`https://${TEST_REF}.supabase.co`)).toBe(TEST_REF);
    expect(supabaseUrlRef(`https://${TEST_REF}.supabase.co/`)).toBe(TEST_REF);
    expect(supabaseUrlRef(`https://${TEST_REF}.supabase.co.evil.example`)).toBeNull();
    expect(supabaseUrlRef(`http://${TEST_REF}.supabase.co`)).toBeNull();
    expect(supabaseUrlRef(undefined)).toBeNull();
  });

  it("splits and trims the allow-list", () => {
    expect(parseRefList(` a, b ,,c `)).toEqual(["a", "b", "c"]);
    expect(parseRefList(undefined)).toEqual([]);
  });
});

describe("checkTestTarget", () => {
  it("accepts a local database without a ref check on the Supabase URL", () => {
    expect(checkTestTarget({ DATABASE_URL: LOCAL, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" })).toMatchObject({ ok: true, isLocal: true });
  });

  it("accepts an allow-listed project whose Auth URL is the same project", () => {
    expect(checkTestTarget(remote)).toEqual({ ok: true, hostname: `db.${TEST_REF}.supabase.co`, ref: TEST_REF, isLocal: false });
  });

  it.each([
    ["APP_ENV is production", { APP_ENV: "production" }, /production/],
    ["VERCEL_ENV is production", { VERCEL_ENV: "production" }, /production/],
    ["the ref is not allow-listed", { ALLOWED_TEST_PROJECT_REFS: OTHER_REF }, /ALLOWED_TEST_PROJECT_REFS/],
    ["the allow-list only holds a substring of the ref", { ALLOWED_TEST_PROJECT_REFS: TEST_REF.slice(0, 10) }, /ALLOWED_TEST_PROJECT_REFS/],
    ["the Supabase URL is another project", { NEXT_PUBLIC_SUPABASE_URL: `https://${OTHER_REF}.supabase.co` }, /different projects/],
    ["the Supabase URL is missing", { NEXT_PUBLIC_SUPABASE_URL: undefined }, /different projects/],
    ["the two database URLs disagree", { DIRECT_DATABASE_URL: LOCAL }, /different targets/],
    ["one database URL is not allowed", { DATABASE_URL: pooler(OTHER_REF) }, /ALLOWED_TEST_PROJECT_REFS/],
  ])("refuses when %s", (_label, override, reason) => {
    const check = checkTestTarget({ ...remote, ...override });
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.reason).toMatch(reason);
  });

  it("refuses when no database URL is set", () => {
    expect(checkTestTarget({}).ok).toBe(false);
  });
});
