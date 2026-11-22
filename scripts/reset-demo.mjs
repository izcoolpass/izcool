// Wipes the DEMO database so `scripts/migrate.mjs` can rebuild it from zero (D121). Run nightly by
// .github/workflows/demo-reset.yml, followed by migrate.mjs and seed-demo.mjs. Never run by hand
// against anything but the demo project.
//
// Safety, ALL required (exit code 2 otherwise):
//   1. checkTestTarget: APP_ENV/VERCEL_ENV is not production, the database is a project listed in
//      ALLOWED_TEST_PROJECT_REFS and Supabase Auth belongs to that same project;
//   2. DEMO_PROJECT_REF equals the ref of every database URL and of NEXT_PUBLIC_SUPABASE_URL;
//   3. DEMO_RESET_CONFIRM is exactly "apagar-dados-da-demo";
//   4. the database comment is exactly "izcool-demo" (set once by hand; it survives the wipe);
//   5. every account in auth.users (and app.accounts) is a fictitious @demo.izcool.com.br one. An
//      empty database is fine (first run).
//
// What the wipe removes, and why that is all re-running the migrations would conflict with:
//   - the pg_cron job `unipass-daily-maintenance` (it calls a function that is about to disappear);
//   - schemas `app_private` and `app` with everything inside (tables, types, functions, triggers,
//     policies, grants, default privileges);
//   - supabase_migrations.schema_migrations rows (so migrate.mjs applies every file again);
//   - auth.users (fictitious only; the guard above), which cascades to identities and sessions.
// Left alone on purpose: extensions (`create extension if not exists`) and the storage buckets themselves
// (inserted with `on conflict do update`). The FILES in the three buckets (the seed's photos and logos, D122)
// are deleted through the Storage API right before the SQL wipe, because Supabase blocks direct deletes on
// storage.objects; any object still there afterwards is reported as a warning.
import { DEMO_BUCKETS, emptyDemoBuckets } from "./lib/demo-files.mjs";
import { checkDemoMarker, checkResetConfirm, DEMO_DB_MARKER_SQL, decideWipe, NOT_DEMO_EMAIL_SQL } from "./lib/demo-guard.mjs";
import { openDemoTarget } from "./lib/demo-target.mjs";

const confirm = checkResetConfirm(process.env);
if (!confirm.ok) {
  console.error(`Refused: ${confirm.reason}.`);
  process.exit(2);
}

const { sql, supabase, label } = openDemoTarget();

/** Number of rows of `table` whose email is not a demo address; 0 when the table does not exist. */
async function foreignAccounts(table, db = sql) {
  const [exists] = await db`select to_regclass(${table}) is not null as present`;
  if (!exists.present) return null;
  const [row] = await db.unsafe(`select count(*)::int as n from ${table} where ${NOT_DEMO_EMAIL_SQL}`);
  return row.n;
}

try {
  const [marked] = await sql.unsafe(DEMO_DB_MARKER_SQL);
  const marker = checkDemoMarker(marked?.marker ?? null);
  if (!marker.ok) {
    console.error(`Refused: ${marker.reason}. Nothing was changed.`);
    process.exit(2);
  }
  const authCount = await foreignAccounts("auth.users");
  if (authCount === null) {
    console.error("Refused: auth.users does not exist, so this is not a Supabase project. Nothing was changed.");
    process.exit(2);
  }
  const appCount = (await foreignAccounts("app.accounts")) ?? 0;
  const decision = decideWipe(authCount + appCount);
  if (!decision.ok) {
    console.error(`Refused: ${decision.reason}.`);
    process.exit(2);
  }

  // All guards passed: wipe the database first. The buckets are emptied only after it commits (D122),
  // so a failed wipe never leaves photo and logo rows pointing at deleted files.
  const done = await sql.begin(async (tx) => {
    await tx`set local lock_timeout = '30s'`;
    // Checked again inside the transaction that deletes, in case an account appeared since the first look.
    const again = decideWipe((await foreignAccounts("auth.users", tx)) + ((await foreignAccounts("app.accounts", tx)) ?? 0));
    if (!again.ok) throw new Error(again.reason);
    const [cron] = await tx`select to_regclass('cron.job') is not null as present`;
    let unscheduled = 0;
    if (cron.present) {
      try {
        await tx.savepoint(async (sp) => {
          const jobs = await sp`select cron.unschedule(jobid) from cron.job where jobname = 'unipass-daily-maintenance'`;
          unscheduled = jobs.length;
        });
      } catch (error) {
        console.warn(`warning: could not unschedule the pg_cron job (${error.message}); the migrations reschedule it anyway.`);
      }
    }
    await tx.unsafe("drop schema if exists app_private cascade");
    await tx.unsafe("drop schema if exists app cascade");
    const [migrations] = await tx`select to_regclass('supabase_migrations.schema_migrations') is not null as present`;
    let forgotten = 0;
    if (migrations.present) forgotten = (await tx.unsafe("delete from supabase_migrations.schema_migrations")).count;
    const users = await tx.unsafe(`delete from auth.users where not (${NOT_DEMO_EMAIL_SQL})`);
    const [left] = await tx.unsafe("select count(*)::int as n from auth.users");
    if (left.n !== 0) throw new Error(`auth.users still has ${left.n} row(s) after the wipe; rolled back, nothing was changed`);
    return { unscheduled, forgotten, users: users.count };
  });

  // After the commit the files are orphans; a failed delete only leaves orphans (warned below), and the
  // seed uploads to fresh UUID paths, so nothing conflicts.
  const removedFiles = await emptyDemoBuckets(supabase.storage);
  const fileCount = Object.values(removedFiles).reduce((sum, n) => sum + n, 0);

  const [storage] = await sql`select to_regclass('storage.objects') is not null as present`;
  if (storage.present) {
    const [left] = await sql`select count(*)::int as n from storage.objects where bucket_id in ${sql(DEMO_BUCKETS)}`;
    if (left.n > 0) console.warn(`warning: ${left.n} object(s) remain in the storage buckets after the reset.`);
  }

  console.log(`Demo reset done (${label}): schemas app and app_private dropped, ${done.forgotten} migration record(s) forgotten, ${done.users} fictitious account(s) deleted, ${done.unscheduled} cron job(s) unscheduled, ${fileCount} storage file(s) deleted.`);
} finally {
  await sql.end({ timeout: 5 });
}
