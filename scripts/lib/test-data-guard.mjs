// Pure checks for scripts/test-data.mjs. No I/O. Unit-tested in tests/unit/harness/test-data-guard.test.ts.
import { checkTestTarget } from "./db-target.mjs";

/**
 * The database must be local or a project whose ref is listed (exactly) in ALLOWED_TEST_PROJECT_REFS
 * (the same rule the seeds and the integration tests use). Never echoes URLs or secrets.
 * @returns {{ ok: true, label: string } | { ok: false, reason: string }}
 */
export function checkSqlTarget(env) {
  const check = checkTestTarget(env);
  if (!check.ok) return { ok: false, reason: check.reason.replace(/postgres(ql)?:\/\/\S+/g, "<url>") };
  return { ok: true, label: check.isLocal ? "local" : check.ref };
}

const TX_CONTROL = /^\s*(begin|commit|rollback|end|start\s+transaction|savepoint|release|abort)\b/im;

/** The script owns the transaction: user SQL must not open, close or checkpoint one. */
export function checkSqlText(text) {
  if (typeof text !== "string" || !text.trim()) return { ok: false, reason: "empty SQL" };
  if (TX_CONTROL.test(text)) {
    return { ok: false, reason: "SQL must not contain BEGIN/COMMIT/ROLLBACK/SAVEPOINT; the script wraps it in its own transaction" };
  }
  return { ok: true };
}
