import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "../env";

let cached: SupabaseClient | undefined;

/**
 * Service-role client for the Storage API only (private buckets: upload, delete, short-lived signed
 * URLs). The browser never gets a Storage client; it only loads signed URLs this server produced.
 * Importable only from `*\/infrastructure/privileged*.ts` files (ESLint).
 */
export function storageBucket(bucket: string): ReturnType<SupabaseClient["storage"]["from"]> {
  const env = serverEnv();
  cached ??= createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return cached.storage.from(bucket);
}
