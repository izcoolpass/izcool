/**
 * Refuses to run integration tests against anything that is not an allow-listed local/test
 * database (SPECKS V26: refs come from CI variables, never hardcoded). Same rules as the data
 * scripts (scripts/lib/db-target.mjs): exact project ref, Supabase Auth from that same project,
 * and never with APP_ENV or VERCEL_ENV set to production.
 */
import { checkTestTarget } from "../../scripts/lib/db-target.mjs";

const check = checkTestTarget(process.env);

if (!check.ok) {
  throw new Error(
    `Integration tests refused: ${check.reason}. DATABASE_URL must be a local database or a project listed in ALLOWED_TEST_PROJECT_REFS, NEXT_PUBLIC_SUPABASE_URL must be the same project, and APP_ENV/VERCEL_ENV must not be production.`,
  );
}
