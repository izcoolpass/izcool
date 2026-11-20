import { createClient } from "@supabase/supabase-js";

/**
 * Reusable Auth users for integration tests (accounts need a real auth.users row). Created once
 * through the Admin API and reused across runs; everything built on top of them is rolled back.
 * These accounts only exist in the allow-listed TEST project (integration-guard.ts).
 */
const POOL_SIZE = 12;
let cache: string[] | undefined;

export async function testUserIds(): Promise<string[]> {
  if (cache) return cache;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required");
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const wanted = Array.from({ length: POOL_SIZE }, (_, i) => `rls-test-${String(i + 1).padStart(2, "0")}@unipass.test`);
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const byEmail = new Map(data.users.map((u) => [u.email ?? "", u.id]));

  const ids: string[] = [];
  for (const email of wanted) {
    let id = byEmail.get(email);
    if (!id) {
      const created = await admin.auth.admin.createUser({ email, email_confirm: true, password: crypto.randomUUID() + "Aa1" });
      if (created.error) throw created.error;
      id = created.data.user.id;
    }
    ids.push(id);
  }
  cache = ids;
  return ids;
}
