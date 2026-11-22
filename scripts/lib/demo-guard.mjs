// Pure guards for the demo reset and seed (D121). No I/O, no process access: unit-tested in
// tests/unit/harness/demo-guard.test.ts.
import { parseDbTarget, supabaseUrlRef } from "./db-target.mjs";
import { DEMO_EMAIL_DOMAIN } from "./demo-login.mjs";

export const DEMO_RESET_PHRASE = "apagar-dados-da-demo";
const REF = /^[a-z0-9]{20}$/;

/**
 * DEMO_PROJECT_REF must be set and equal (exactly) to the ref of every database URL that is set and
 * of NEXT_PUBLIC_SUPABASE_URL. A local database never matches: the demo is always a remote project.
 */
export function checkDemoRef(env) {
  const demoRef = (env.DEMO_PROJECT_REF ?? "").trim();
  if (!REF.test(demoRef)) return { ok: false, reason: "DEMO_PROJECT_REF must be set to the 20-character project ref of the demo" };
  const urls = [
    ["DIRECT_DATABASE_URL", env.DIRECT_DATABASE_URL],
    ["DATABASE_URL", env.DATABASE_URL],
  ].filter(([, value]) => Boolean(value));
  if (urls.length === 0) return { ok: false, reason: "DATABASE_URL must be set" };
  for (const [name, url] of urls) {
    if (parseDbTarget(url)?.ref !== demoRef) return { ok: false, reason: `${name} does not belong to DEMO_PROJECT_REF` };
  }
  if (supabaseUrlRef(env.NEXT_PUBLIC_SUPABASE_URL) !== demoRef) {
    return { ok: false, reason: "NEXT_PUBLIC_SUPABASE_URL does not belong to DEMO_PROJECT_REF" };
  }
  return { ok: true, ref: demoRef };
}

export function checkResetConfirm(env) {
  if (env.DEMO_RESET_CONFIRM !== DEMO_RESET_PHRASE) {
    return { ok: false, reason: `DEMO_RESET_CONFIRM must be exactly "${DEMO_RESET_PHRASE}"` };
  }
  return { ok: true };
}

export function checkDemoSecret(env) {
  if (typeof env.DEMO_LOGIN_SECRET !== "string" || env.DEMO_LOGIN_SECRET.length < 32) {
    return { ok: false, reason: "DEMO_LOGIN_SECRET must be set with at least 32 characters" };
  }
  return { ok: true };
}

/** True when the address belongs to the fictitious demo domain. */
export const isDemoEmail = (email) => typeof email === "string" && email.toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`);

/** SQL predicate (on a column named `email`) that matches rows that are NOT demo accounts. */
export const NOT_DEMO_EMAIL_SQL = `email is null or lower(email::text) not like '%@${DEMO_EMAIL_DOMAIN}'`;

/** Decides from the number of accounts outside the demo domain whether the wipe may go on. */
export function decideWipe(foreignAccounts) {
  if (!Number.isInteger(foreignAccounts) || foreignAccounts < 0) return { ok: false, reason: "could not count the accounts of this database" };
  if (foreignAccounts > 0) {
    return { ok: false, reason: `this database has real accounts (${foreignAccounts} outside @${DEMO_EMAIL_DOMAIN}); nothing was changed` };
  }
  return { ok: true };
}

/** The comment set once, by hand, on the demo database (`comment on database postgres is 'izcool-demo'`). It survives the wipe. */
export const DEMO_DB_MARKER = "izcool-demo";
export const DEMO_DB_MARKER_SQL = "select shobj_description(oid, 'pg_database') as marker from pg_database where datname = current_database()";

/** Allows the reset only when the database comment equals the marker exactly. */
export function checkDemoMarker(marker) {
  if (marker === DEMO_DB_MARKER) return { ok: true };
  return {
    ok: false,
    reason: `this database is not marked as the demo. In the SQL editor of izcool-demo run: comment on database postgres is '${DEMO_DB_MARKER}';`,
  };
}
