// Runs SQL against the TEST database only, inside one transaction. Never prints URLs or secrets.
//
// Usage:
//   node --env-file=.env.local scripts/test-data.mjs --file path/to/query.sql [--dry-run] [--rows]
//   node --env-file=.env.local scripts/test-data.mjs --sql "select count(*) from app.members" [--dry-run] [--rows]
//
// - Refuses unless the database is local or its ref is in ALLOWED_TEST_PROJECT_REFS (AGENTS.md).
// - --dry-run rolls the transaction back after running, so you see the effect without keeping it.
// - Prints the command and row count of the LAST statement; use RETURNING or a CTE for a precise
//   count of a multi-step clean-up. --rows also prints up to 20 result rows (may contain PII: avoid
//   it on member tables).
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { checkSqlTarget, checkSqlText } from "./lib/test-data-guard.mjs";

const fail = (message) => {
  console.error(message);
  process.exit(2);
};

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const value = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

const filePath = value("--file");
const inline = value("--sql");
if ((filePath && inline) || (!filePath && !inline)) fail("Pass exactly one of --file <path.sql> or --sql \"<statement>\".");
const text = filePath ? readFileSync(filePath, "utf8") : inline;

const target = checkSqlTarget(process.env);
if (!target.ok) fail(`Refused: ${target.reason}.`);
const sqlCheck = checkSqlText(text);
if (!sqlCheck.ok) fail(`Refused: ${sqlCheck.reason}.`);

const dryRun = flag("--dry-run");
const url = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
const sql = postgres(url, { prepare: false, max: 1, onnotice: () => undefined });
const ROLLBACK = Symbol("dry-run");

try {
  let summary;
  try {
    await sql.begin(async (tx) => {
      const result = await tx.unsafe(text);
      summary = { command: result.command ?? "?", count: result.count ?? result.length ?? 0, rows: [...result].slice(0, 20) };
      if (dryRun) throw ROLLBACK;
    });
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
  console.log(`target: ${target.label}`);
  console.log(`${summary.command}: ${summary.count} row(s)`);
  if (flag("--rows") && summary.rows.length) console.table(summary.rows);
  console.log(dryRun ? "dry-run: rolled back, nothing was kept" : "committed");
} catch (error) {
  console.error(`SQL failed, transaction rolled back: ${error?.code ?? ""} ${error?.message ?? error}`.replace(/postgres(ql)?:\/\/\S+/g, "<url>"));
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
