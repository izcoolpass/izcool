// Read-only overview of the connected database: schemas, table counts, extensions, migrations.
// Usage: node --env-file=.env.local scripts/db-inspect.mjs
import postgres from "postgres";

const sql = postgres(process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL, { prepare: false, max: 1 });
try {
  const schemas = await sql`
    select n.nspname as schema, count(c.oid)::int as tables
    from pg_namespace n left join pg_class c on c.relnamespace = n.oid and c.relkind in ('r','p')
    where n.nspname not like 'pg_%' and n.nspname <> 'information_schema'
    group by 1 order by 1`;
  console.table(schemas);
  const pub = await sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`;
  console.log("public tables:", pub.map((r) => r.table_name).join(", ") || "(none)");
  const ext = await sql`select extname, extversion from pg_extension order by 1`;
  console.log("extensions:", ext.map((e) => `${e.extname}@${e.extversion}`).join(", "));
  const mig = await sql`select to_regclass('supabase_migrations.schema_migrations') as t`;
  if (mig[0].t) {
    const rows = await sql`select version, name from supabase_migrations.schema_migrations order by version desc limit 5`;
    console.log("latest supabase migrations:", rows.map((r) => `${r.version} ${r.name ?? ""}`).join(" | "));
  }
  const users = await sql`select count(*)::int as n from auth.users`;
  console.log("auth.users:", users[0].n);
  const vault = await sql`select count(*)::int as n from vault.secrets`.catch(() => [{ n: "n/a" }]);
  console.log("vault secrets:", vault[0].n);
} finally {
  await sql.end({ timeout: 2 });
}
