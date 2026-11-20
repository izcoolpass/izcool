// Pure parsing of "which Supabase project is this?" — shared by the scripts that write data
// (scripts/lib/test-target.mjs, scripts/migrate.mjs) and the integration-test guard
// (tests/setup/integration-guard.ts). No I/O, no process access: unit-tested in
// tests/unit/shared/db-target.test.ts. Types: db-target.d.mts.
//
// A project ref is matched exactly, never as a substring: it comes from the direct host
// `db.<ref>.supabase.co` or from the pooler username `postgres.<ref>`.

const REF = "[a-z0-9]{20}";
const DIRECT_HOST = new RegExp(`^db\\.(${REF})\\.supabase\\.co$`);
const POOLER_USER = new RegExp(`^postgres\\.(${REF})$`);
const API_URL = new RegExp(`^https://(${REF})\\.supabase\\.co(/|$)`);
const LOCAL_HOST = /^(127\.0\.0\.1|localhost|supabase_db_[\w-]+)$/;

/** Parses a postgres:// URL. Returns null when it is missing or unparseable. */
export function parseDbTarget(url) {
  if (!url) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const { hostname, username } = parsed;
  if (!hostname) return null;
  const ref = DIRECT_HOST.exec(hostname)?.[1] ?? POOLER_USER.exec(decodeURIComponent(username))?.[1] ?? null;
  return { hostname, ref, isLocal: LOCAL_HOST.test(hostname) };
}

/** The project ref of a `https://<ref>.supabase.co` API URL, or null. */
export function supabaseUrlRef(url) {
  return API_URL.exec(url ?? "")?.[1] ?? null;
}

/** `"a, b,,c"` → `["a", "b", "c"]`. */
export function parseRefList(raw) {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Decides whether `env` points at a database that test tooling may write to:
 * - never when APP_ENV or VERCEL_ENV is "production";
 * - every database URL that is set (DIRECT_DATABASE_URL, DATABASE_URL) must be local, or an
 *   exact ref listed in ALLOWED_TEST_PROJECT_REFS — and they must all be the same target;
 * - when remote, NEXT_PUBLIC_SUPABASE_URL must belong to that same project.
 */
export function checkTestTarget(env) {
  if (env.APP_ENV === "production" || env.VERCEL_ENV === "production") {
    return { ok: false, reason: "APP_ENV/VERCEL_ENV is production" };
  }
  const urls = [env.DIRECT_DATABASE_URL, env.DATABASE_URL].filter(Boolean);
  if (urls.length === 0) return { ok: false, reason: "DIRECT_DATABASE_URL or DATABASE_URL must be set" };

  const allowed = parseRefList(env.ALLOWED_TEST_PROJECT_REFS);
  const targets = [];
  for (const url of urls) {
    const target = parseDbTarget(url);
    if (!target) return { ok: false, reason: "a database URL is not a valid postgres:// URL" };
    if (!target.isLocal && !(target.ref && allowed.includes(target.ref))) {
      return { ok: false, reason: `${target.hostname} is not local and not in ALLOWED_TEST_PROJECT_REFS` };
    }
    targets.push(target);
  }
  const [first] = targets;
  if (targets.some((t) => t.isLocal !== first.isLocal || t.ref !== first.ref)) {
    return { ok: false, reason: "DIRECT_DATABASE_URL and DATABASE_URL point at different targets" };
  }
  if (!first.isLocal && supabaseUrlRef(env.NEXT_PUBLIC_SUPABASE_URL) !== first.ref) {
    return { ok: false, reason: "NEXT_PUBLIC_SUPABASE_URL and the database belong to different projects" };
  }
  return { ok: true, hostname: first.hostname, ref: first.ref, isLocal: first.isLocal };
}
