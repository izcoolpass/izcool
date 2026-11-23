// Shared by the scripts that write test data (seed-test, seed-volume, perf-pages).
//
// Safety (AGENTS.md): `openTestTarget()` exits unless the database is local or a project listed in
// ALLOWED_TEST_PROJECT_REFS, unless Supabase Auth belongs to that same project, and never with
// APP_ENV/VERCEL_ENV=production (rules in ./db-target.mjs, shared with the integration-test guard).
// There is no production switch at all.
import { createCipheriv, createHmac, randomBytes, randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { checkTestTarget } from "./db-target.mjs";

export function openTestTarget() {
  const check = checkTestTarget(process.env);
  if (!check.ok) {
    console.error(`Refused: ${check.reason}.`);
    process.exit(2);
  }
  const { isLocal, ref } = check;
  const url = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
  const sql = postgres(url, { prepare: false, max: 1, onnotice: () => undefined });
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { sql, supabase, admin: supabase.auth.admin, isLocal, label: isLocal ? "local" : ref };
}

// --- Same primitives as src/shared/infrastructure/crypto/pii.ts --------------------------------
export function piiTools() {
  const hmacKey = Buffer.from(process.env.PII_HMAC_KEY ?? "", "base64");
  const ring = JSON.parse(process.env.PII_KEYS ?? "{}");
  const kid = process.env.PII_ACTIVE_KID ?? "";
  if (hmacKey.length !== 32 || !ring[kid]) throw new Error("PII_HMAC_KEY / PII_KEYS / PII_ACTIVE_KID are required");
  const digest = (value, domain) => createHmac("sha256", hmacKey).update(`${domain}\u0000${value}`, "utf8").digest("hex");
  function encrypt(plaintext, aad) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", Buffer.from(ring[kid], "base64"), iv, { authTagLength: 16 });
    cipher.setAAD(Buffer.from(aad, "utf8"));
    const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    return ["v1", kid, iv.toString("base64url"), body.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(":");
  }
  return { digest, encrypt };
}

export function randomCpf() {
  const d = Array.from({ length: 9 }, () => randomInt(10));
  if (new Set(d).size === 1) d[0] = (d[0] + 1) % 10;
  for (const len of [9, 10]) {
    const sum = d.slice(0, len).reduce((acc, n, i) => acc + n * (len + 1 - i), 0);
    const rest = (sum * 10) % 11;
    d.push(rest === 10 ? 0 : rest);
  }
  return d.join("");
}

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const randomCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
export const randomPassword = () => `Up${randomBytes(9).toString("base64url")}7`;

// --- Fixture writers (owner connection; RLS does not apply) ---------------------------------------
export function fixtures({ sql, admin }) {
  const { digest, encrypt } = piiTools();

  async function authUser(email, password, fullName) {
    const { data } = await admin.listUsers({ perPage: 1000 });
    const existing = data?.users.find((u) => u.email === email);
    if (existing) {
      const { error } = await admin.updateUserById(existing.id, { password, email_confirm: true, ban_duration: "none" });
      if (error) throw error;
      return existing.id;
    }
    const { data: created, error } = await admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
    if (error) throw error;
    return created.user.id;
  }

  /** An active account with a fresh random password (returned, never stored). */
  async function account(email, fullName) {
    const password = randomPassword();
    const id = await authUser(email, password, fullName);
    await sql`insert into app.accounts (id, full_name, email, status, email_verified_at) values (${id}, ${fullName}, ${email}, 'active', now())
              on conflict (id) do update set status = 'active', full_name = excluded.full_name`;
    // D126 sends anyone who has not accepted the documents in force to /aceite. Test accounts accept
    // every version in force now, like a person who activated today (the gate itself has its own tests).
    await sql`insert into app.consents (account_id, subject_digest, doc_type, version)
      select ${id}, ${digest(email.trim().toLowerCase(), "subject")}, d.doc_type, d.version
        from (select distinct on (doc_type) doc_type, version from app.legal_documents
               where effective_at <= now() order by doc_type, effective_at desc) d
      on conflict (account_id, doc_type, version) where account_id is not null do nothing`;
    return { id, email, password };
  }

  async function school(slug, name, prefix, networkId, memberLimit = 500) {
    const [row] = await sql`insert into app.schools (plan_id, name, slug, member_code_prefix, member_limit, network_id, status)
      values ('essencial', ${name}, ${slug}, ${prefix}, ${memberLimit}, ${networkId}, 'active')
      on conflict (slug) do update set name = excluded.name, member_limit = greatest(app.schools.member_limit, excluded.member_limit) returning id`;
    await sql`insert into app.school_settings (school_id) values (${row.id}) on conflict do nothing`;
    return row.id;
  }

  async function card(schoolId, accountId, fullName, kind = "student") {
    const [existing] = await sql`select id from app.members where school_id = ${schoolId} and account_id = ${accountId}`;
    if (existing) return existing.id;
    const cpf = randomCpf();
    const [row] = await sql`insert into app.members (school_id, kind, full_name, cpf_digest, cpf_ciphertext, birth_date, account_id, activated_at, valid_until)
      values (${schoolId}, ${kind}, ${fullName}, ${digest(cpf, "cpf")}, ${encrypt(cpf, "members.cpf")}, '2005-05-05', ${accountId}, now(),
              ${kind === "employee" ? null : "2027-12-31"}) returning id`;
    return row.id;
  }

  const role = (accountId, r, scope = {}) =>
    sql`insert into app.role_assignments (account_id, role, school_id, network_id, partner_id)
        values (${accountId}, ${r}, ${scope.schoolId ?? null}, ${scope.networkId ?? null}, ${scope.partnerId ?? null}) on conflict do nothing`;

  return { account, school, card, role, digest, encrypt };
}
