// Pure matcher behind the Claude Code PreToolUse(Bash) hook. No I/O: staged files come in through
// a callback so tests can inject them. Unit-tested in tests/unit/harness/guard-bash.test.ts.
//
// checkCommand(command, getStaged) -> null (allow) or { reason } (block).
// getStaged() -> [{ path, size }] for `git diff --cached`, called only for `git commit`.

export const MAX_STAGED_BYTES = 1024 * 1024;

/** Splits a command line on && || ; | & ( ) and newlines outside quotes, then tokenizes each segment. */
export function splitSegments(command) {
  const segments = [];
  let tokens = [];
  let current = "";
  let hasToken = false;
  let quote = null;
  const pushToken = () => {
    if (hasToken) tokens.push(current);
    current = "";
    hasToken = false;
  };
  const pushSegment = () => {
    pushToken();
    if (tokens.length) segments.push(tokens);
    tokens = [];
  };
  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === "\\" && quote === '"' && i + 1 < command.length) current += command[++i];
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      hasToken = true;
    } else if (ch === "\\" && i + 1 < command.length) {
      current += command[++i];
      hasToken = true;
    } else if (";|&\n()".includes(ch)) {
      pushSegment();
    } else if (ch === " " || ch === "\t" || ch === "\r") {
      pushToken();
    } else {
      current += ch;
      hasToken = true;
    }
  }
  pushSegment();
  return segments;
}

const WRAPPERS = new Set(["env", "command", "sudo", "npx", "time"]);

/** Drops leading VAR=value assignments and env/sudo/npx wrappers (and `npm exec`). */
function stripPrefixes(tokens) {
  let t = [...tokens];
  for (;;) {
    if (t.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(t[0])) t = t.slice(1);
    else if (t.length && WRAPPERS.has(t[0])) t = t.slice(1);
    else if (t.length > 1 && t[0] === "npm" && t[1] === "exec") t = t.slice(2);
    else if (t.length > 1 && t[0].startsWith("-") && tokens.length !== t.length) t = t.slice(1);
    else break;
  }
  return t;
}

/** `git [-C dir] [-c k=v] <sub> args` -> { sub, args } */
function parseGit(tokens) {
  let i = 1;
  while (i < tokens.length && tokens[i].startsWith("-")) {
    i += ["-C", "-c", "--git-dir", "--work-tree", "--namespace"].includes(tokens[i]) ? 2 : 1;
  }
  return { sub: tokens[i], args: tokens.slice(i + 1) };
}

const VALUE_FLAGS = new Set(["-m", "-F", "-C", "-c", "--message", "--file", "--author", "--date", "--template"]);

const block = (reason) => ({ reason });

function isCommitAll(arg) {
  if (arg === "--all") return true;
  if (!/^-[a-zA-Z]+$/.test(arg)) return false;
  // Letters after a value-taking short flag (m, F, C, c) are that flag's value, not more flags.
  const flags = arg.slice(1).replace(/[mFCc].*$/, "");
  return flags.includes("a");
}

function checkGit(tokens, getStaged) {
  const { sub, args } = parseGit(tokens);
  if (sub === "add") {
    const bad = args.find((a) => a === "-A" || a === "--all" || a === "." || a === "./" || /^-[a-zA-Z]*A[a-zA-Z]*$/.test(a));
    if (bad) {
      return block(
        `Blocked: "git add ${bad}" can stage untracked root files such as login.txt (credential notes). Stage explicit paths and read "git status --short" first.`,
      );
    }
  }
  if (sub === "commit") {
    let skip = false;
    for (const a of args) {
      if (skip) {
        skip = false;
      } else if (VALUE_FLAGS.has(a)) {
        skip = true;
      } else if (isCommitAll(a)) {
        return block('Blocked: "git commit -a/--all" stages every tracked change without review. Stage explicit paths with "git add <path>".');
      }
    }
    for (const f of getStaged?.() ?? []) {
      const base = f.path.split("/").pop() ?? f.path;
      if (base === "login.txt") {
        return block(`Blocked: ${f.path} is staged. It holds test credentials and must never be committed. Run "git restore --staged ${f.path}".`);
      }
      if (base.startsWith(".env") && base !== ".env.example") {
        return block(`Blocked: ${f.path} is staged. Only .env.example may be committed. Run "git restore --staged ${f.path}".`);
      }
      if (f.size > MAX_STAGED_BYTES) {
        return block(`Blocked: ${f.path} is staged and larger than 1 MB (${f.size} bytes). Confirm it is intended, or unstage it.`);
      }
    }
  }
  if (sub === "push") {
    const force = args.find(
      (a) => a === "--force" || a.startsWith("--force-") || a.startsWith("--force=") || /^-[a-zA-Z]*f[a-zA-Z]*$/.test(a) || /^\+\S/.test(a),
    );
    if (force) return block(`Blocked: forced push (${force}). AGENTS.md forbids force-push and rewriting published history.`);
    if (args.some((a) => a.includes("producao"))) {
      return block("Blocked: pushing to the producao remote needs the owner and the production passphrase from AGENTS.md; Claude never pushes there.");
    }
  }
  return null;
}

function checkSegment(tokens, getStaged) {
  const t = stripPrefixes(tokens);
  if (!t.length) return null;
  const [cmd, a1, a2] = t;
  if (cmd === "git") return checkGit(t, getStaged);
  if (cmd === "gh" && a1 === "pr" && a2 === "merge") {
    return block("Blocked: gh pr merge. The owner merges pull requests; report the PR link and the CI result instead.");
  }
  if (cmd === "supabase" && a1 === "db" && a2 === "push") {
    return block("Blocked: supabase db push. Migrations go through npm run db:migrate (scripts/migrate.mjs), test project first.");
  }
  if (cmd === "supabase" && a1 === "link") {
    return block("Blocked: supabase link. Do not link the CLI to a Supabase project from an agent session.");
  }
  const isSeed = t.some((x) => /^db:seed(-volume)?$/.test(x) || /seed-(test|volume)\.mjs$/.test(x));
  if (isSeed && t.includes("--production")) {
    return block("Blocked: seeds never run against production (AGENTS.md); --production is not supported for them.");
  }
  return null;
}

export function checkCommand(command, getStaged) {
  if (typeof command !== "string" || !command.trim()) return null;
  for (const tokens of splitSegments(command)) {
    const verdict = checkSegment(tokens, getStaged);
    if (verdict) return verdict;
  }
  return null;
}
