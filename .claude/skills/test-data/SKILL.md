---
name: test-data
description: Run SQL against the izcool pass TEST database only, inside one transaction, with an optional dry-run. Use to inspect data when a bug report depends on it, and to clean up records created only for testing (temporary attendants, requests). Refuses production.
---

# test-data

`scripts/test-data.mjs` runs a SQL file or one inline statement in a transaction. It refuses unless `DATABASE_URL` (or `DIRECT_DATABASE_URL`) is a local database or a Supabase project whose exact ref is listed in `ALLOWED_TEST_PROJECT_REFS`, `NEXT_PUBLIC_SUPABASE_URL` is the same project, and `APP_ENV`/`VERCEL_ENV` are not `production` (same rule as the seeds and integration tests, `scripts/lib/db-target.mjs`). It never prints URLs or secrets.

## Usage

```
node --env-file=.env.local scripts/test-data.mjs --sql "select count(*) from app.partner_staff" 
node --env-file=.env.local scripts/test-data.mjs --file path/to/fix.sql --dry-run
```

- `--dry-run` runs everything, shows the row count, then rolls back. Always dry-run a write first, read the count, then run it for real.
- Output is the command and row count of the last statement. For a precise count of a multi-step clean-up, end with a `delete ... returning id` or use a CTE.
- `--rows` also prints up to 20 result rows. Avoid it on member, CPF or contact tables (PII).
- Do not put `BEGIN`/`COMMIT`/`ROLLBACK`/`SAVEPOINT` in the SQL; the script rejects it.
- Tables live in schema `app`; check column names in `db/schema` or the migration before writing SQL.

## Rules

- Delete only what you created, by an exact marker (name like `ZZ Temp Check`), never by a broad filter.
- Rows with history cannot go: `app.redemptions` references staff, members and partners with `ON DELETE RESTRICT`. Suspend or leave them and report to the owner.
- Never use this for production data. Production needs the AGENTS.md passphrase and goes through `npm run db:migrate --production`, not this script.
- Do not run it just to look around; use it when the task needs the data.
