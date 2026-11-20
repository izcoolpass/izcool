// Creates a platform super admin: the Auth user, the account and the role, with an audit row.
// This is how the FIRST login of a new environment is born; every other account comes from an
// invite or an activation code inside the product.
//
// Safety (AGENTS.md): same gate as scripts/migrate.mjs (scripts/lib/production-gate.mjs). On
// production it needs `--production`, MIGRATE_PRODUCTION_REF, an interactive terminal and the
// passphrase typed by the operator. An AI agent must never run the production path.
//
// The password is random, printed ONCE and never stored (V06). Change it at /conta/senha.
//
// Usage:
//   node --env-file=.env.local scripts/create-super-admin.mjs --email=you@domain.com --name="Your Name"
//   add --additional when a super admin already exists; add --production for production.
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { supabaseUrlRef } from "./lib/db-target.mjs";
import { requireWritableTarget } from "./lib/production-gate.mjs";

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => !a.includes("=")));
const value = (key) => argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3).trim();

const email = value("email")?.toLowerCase();
const fullName = value("name");
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) fail("--email=<address> is required and must be an e-mail address.");
if (!fullName || fullName.length < 2 || fullName.length > 120) fail('--name="Full Name" is required (2 to 120 characters).');

const url = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !apiUrl || !secretKey) fail("DATABASE_URL (or DIRECT_DATABASE_URL), NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set.");

const target = await requireWritableTarget(url, flags);
// The Auth user and the account row must land in the same project.
if (!target.isLocal && supabaseUrlRef(apiUrl) !== target.ref) fail("NEXT_PUBLIC_SUPABASE_URL and the database URL point at different projects.");

const sql = postgres(url, { prepare: false, max: 1, onnotice: () => undefined });
const admin = createClient(apiUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;

let createdUserId = null;
try {
  const [{ count: existing }] = await sql`select count(*)::int as count from app.role_assignments where role = 'super_admin' and status = 'active'`;
  if (existing > 0 && !flags.has("--additional")) fail(`This environment already has ${existing} active super admin(s). Pass --additional to add another.`, false);
  const [taken] = await sql`select 1 from app.accounts where email = ${email}`;
  if (taken) fail("An account with this e-mail already exists. Nothing was changed.", false);

  const password = `${randomBytes(18).toString("base64url")}Aa7`;
  const { data, error } = await admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error) throw new Error(`Auth refused to create the user: ${error.message}`);
  createdUserId = data.user.id;

  await sql.begin(async (tx) => {
    await tx`insert into app.accounts (id, full_name, email, status, email_verified_at) values (${createdUserId}, ${fullName}, ${email}, 'active', now())`;
    await tx`insert into app.role_assignments (account_id, role) values (${createdUserId}, 'super_admin')`;
    await tx`select app.write_audit('account.bootstrap_super_admin', 'account', ${createdUserId}::uuid, null, null, null, null, 'scripts/create-super-admin.mjs')`;
  });
  createdUserId = null; // committed: nothing to roll back

  console.log(`\nSuper admin created on ${target.isLocal ? "local" : target.ref}.`);
  console.log(`  e-mail:   ${email}`);
  console.log(`  password: ${password}`);
  console.log("\nThis password is shown only now. Sign in and change it at /conta/senha.\n");
} catch (error) {
  console.error(`\nFailed: ${error.message}`);
  if (createdUserId) {
    // The database write did not commit: do not leave a login without an account behind.
    const { error: undo } = await admin.deleteUser(createdUserId);
    console.error(undo ? `  The Auth user ${createdUserId} could NOT be removed: delete it in the Supabase panel.` : "  The Auth user was removed again. Nothing was left behind.");
  }
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}

function fail(message, usage = true) {
  console.error(`Refused: ${message}`);
  if (usage) console.error('Usage: node --env-file=.env.local scripts/create-super-admin.mjs --email=you@domain.com --name="Your Name" [--additional] [--production]');
  process.exit(2);
}
