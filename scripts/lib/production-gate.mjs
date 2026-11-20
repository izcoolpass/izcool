// The one gate every script that may write to PRODUCTION goes through (AGENTS.md).
//
// A target is allowed without questions when it is local or an exact ref listed in
// ALLOWED_TEST_PROJECT_REFS. Anything else is production and needs ALL of:
//   - the `--production` flag;
//   - MIGRATE_PRODUCTION_REF=<ref> equal to the database's project ref;
//   - an interactive terminal (stdin and stdout are TTYs: CI and agent shells are refused);
//   - the operator typing the AGENTS.md passphrase at the prompt.
// An AI agent must never attempt the production path.
import { createInterface } from "node:readline/promises";
import { parseDbTarget, parseRefList } from "./db-target.mjs";

export const PRODUCTION_PASSPHRASE = "AUTORIZO ENVIAR PARA IZCOOL PRODUCAO";

/**
 * Resolves the database target of `url` and enforces the gate. Exits the process (code 2) when
 * refused. Returns `{ hostname, ref, isLocal, isProduction }` when the script may continue.
 */
export async function requireWritableTarget(url, args, env = process.env) {
  const target = parseDbTarget(url);
  if (!target) throw new Error("DIRECT_DATABASE_URL / DATABASE_URL is not a valid postgres:// URL");
  const { hostname, ref, isLocal } = target;
  const allowed = parseRefList(env.ALLOWED_TEST_PROJECT_REFS);
  if (isLocal || (ref && allowed.includes(ref))) return { ...target, isProduction: false };

  const productionOk = args.has("--production") && ref && env.MIGRATE_PRODUCTION_REF === ref;
  if (!productionOk) {
    console.error(`Refused: ${hostname} (${ref ?? "unknown ref"}) is not local and not in ALLOWED_TEST_PROJECT_REFS.`);
    process.exit(2);
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error("Refused: production needs an interactive terminal (a human at the keyboard).");
    process.exit(2);
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const typed = await rl.question(`PRODUCTION target ${ref}. Type the AGENTS.md passphrase to continue: `);
  rl.close();
  if (typed.trim() !== PRODUCTION_PASSPHRASE) {
    console.error("Refused: passphrase does not match. Nothing was changed.");
    process.exit(2);
  }
  return { ...target, isProduction: true };
}
