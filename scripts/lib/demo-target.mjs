// Opens the demo database for the reset and seed scripts (D121). On top of everything
// `openTestTarget()` enforces (APP_ENV/VERCEL_ENV never production, the database must be a project
// listed in ALLOWED_TEST_PROJECT_REFS, Supabase Auth in that same project) it requires that
// DEMO_PROJECT_REF equals the ref of every URL in use. It exits with code 2 otherwise.
import { checkDemoRef } from "./demo-guard.mjs";
import { openTestTarget } from "./test-target.mjs";

export function openDemoTarget() {
  const check = checkDemoRef(process.env);
  if (!check.ok) {
    console.error(`Refused: ${check.reason}.`);
    process.exit(2);
  }
  return { ...openTestTarget(), demoRef: check.ref };
}
