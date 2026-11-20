// Claude Code PreToolUse hook for the Bash tool (registered in .claude/settings.json).
// Reads the hook JSON on stdin; exit 2 + reason on stderr blocks the command, exit 0 allows it.
// Any internal problem allows the command (fail open): the permission rules still apply.
import { execFileSync } from "node:child_process";
import { checkCommand } from "./guard-rules.mjs";

let payload;
try {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  payload = JSON.parse(raw);
} catch {
  process.exit(0);
}

const command = payload?.tool_input?.command;
const cwd = typeof payload?.cwd === "string" && payload.cwd ? payload.cwd : process.cwd();

function git(args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

function getStaged() {
  try {
    const names = git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"]).split("\0").filter(Boolean);
    return names.map((path) => {
      let size = 0;
      try {
        size = Number(git(["cat-file", "-s", `:${path}`]).trim()) || 0;
      } catch {
        size = 0;
      }
      return { path, size };
    });
  } catch {
    return [];
  }
}

let verdict = null;
try {
  verdict = checkCommand(command, getStaged);
} catch {
  process.exit(0);
}
if (verdict) {
  process.stderr.write(`${verdict.reason}\n`);
  process.exit(2);
}
process.exit(0);
