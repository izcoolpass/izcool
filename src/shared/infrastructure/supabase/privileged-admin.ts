import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "../env";

let cached: SupabaseClient | undefined;

/**
 * Service-role client for the Auth Admin API only (invite, create unconfirmed user, ban). It never
 * reads app data. Importable only from `*\/infrastructure/privileged*.ts` files (ESLint).
 */
export function authAdmin(): SupabaseClient["auth"]["admin"] {
  const env = serverEnv();
  cached ??= createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return cached.auth.admin;
}
