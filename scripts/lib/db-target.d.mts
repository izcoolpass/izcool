export type DbTarget = { hostname: string; ref: string | null; isLocal: boolean };

/** Reads APP_ENV, VERCEL_ENV, DATABASE_URL, DIRECT_DATABASE_URL, ALLOWED_TEST_PROJECT_REFS, NEXT_PUBLIC_SUPABASE_URL. */
export type TargetEnv = { readonly [name: string]: string | undefined };

export type TargetCheck =
  | { ok: true; hostname: string; ref: string | null; isLocal: boolean }
  | { ok: false; reason: string };

export function parseDbTarget(url: string | undefined | null): DbTarget | null;
export function supabaseUrlRef(url: string | undefined | null): string | null;
export function parseRefList(raw: string | undefined | null): string[];
export function checkTestTarget(env: TargetEnv): TargetCheck;
