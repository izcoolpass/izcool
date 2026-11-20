// Applies supabase/migrations/*.sql in order, one transaction per file, recorded in
// supabase_migrations.schema_migrations (the table the Supabase CLI uses).
//
// Safety (AGENTS.md): only local databases or projects listed in ALLOWED_TEST_PROJECT_REFS.
// Production requires ALL of: `--production`, MIGRATE_PRODUCTION_REF=<ref> matching the database, an
// interactive terminal (stdin and stdout are TTYs — CI and agent shells are refused), and the operator
// typing the AGENTS.md passphrase at the prompt. An agent must never attempt this path.
//
// Usage: node --env-file=.env.local scripts/migrate.mjs [--dry-run] [--status] [--production]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { requireWritableTarget } from "./lib/production-gate.mjs";

const args = new Set(process.argv.slice(2));
const url = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("DIRECT_DATABASE_URL or DATABASE_URL must be set");

const { ref, isLocal } = await requireWritableTarget(url, args);

const dir = "supabase/migrations";
const files = readdirSync(dir).filter((f) => /^\d{14}_[\w-]+\.sql$/.test(f)).sort();
const sql = postgres(url, { prepare: false, max: 1, onnotice: (n) => console.log(`  notice: ${n.message}`) });

try {
  await sql`create schema if not exists supabase_migrations`;
  await sql`create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`;
  const applied = new Set((await sql`select version from supabase_migrations.schema_migrations`).map((r) => r.version));

  const pending = files.filter((f) => !applied.has(f.slice(0, 14)));
  console.log(`target ${isLocal ? "local" : ref} · ${files.length} files · ${pending.length} pending`);
  if (args.has("--status")) {
    for (const f of files) console.log(`${applied.has(f.slice(0, 14)) ? "applied" : "pending"}  ${f}`);
    process.exit(0);
  }

  for (const file of pending) {
    const body = readFileSync(join(dir, file), "utf8");
    const version = file.slice(0, 14);
    const name = file.slice(15, -4);
    process.stdout.write(`→ ${file} … `);
    if (args.has("--dry-run")) {
      console.log("skipped (dry run)");
      continue;
    }
    await sql.begin(async (tx) => {
      await tx`set local lock_timeout = '10s'`;
      await tx.unsafe(body);
      await tx`insert into supabase_migrations.schema_migrations (version, name, statements) values (${version}, ${name}, ${[body]})`;
    });
    console.log("ok");
  }
} catch (error) {
  console.error(`\nmigration failed: ${error.message}`);
  if (error.position) console.error(`  at character ${error.position}`);
  if (error.where) console.error(`  where: ${error.where}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 2 });
}
