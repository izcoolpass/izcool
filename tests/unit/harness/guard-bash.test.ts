import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs module without type declarations
import { checkCommand, MAX_STAGED_BYTES, splitSegments } from "../../../scripts/claude-hooks/guard-rules.mjs";

type Staged = { path: string; size: number };
const check = (cmd: string, staged: Staged[] = []): { reason: string } | null => checkCommand(cmd, () => staged);

describe("guard-bash: blocked", () => {
  it.each([
    "git add -A",
    "git add .",
    "git add --all",
    "git add -fA",
    "git -C repo add .",
    "git commit -a -m x",
    'git commit -am "msg"',
    "git commit --all -m x",
    "git push --force",
    "git push -f origin x",
    "git push origin x --force-with-lease",
    "git push origin +main",
    "git push producao main",
    "git push origin feat/x:producao",
    "gh pr merge 12 --squash",
    "supabase db push",
    "npx supabase db push",
    "supabase link --project-ref abc",
    "npx supabase link",
    "npm run db:seed -- --production",
    "npm run db:seed-volume --production",
    "git status && git add -A",
    "npm run verify; git add .",
    "echo hi | git add --all",
    "FOO=1 git add .",
  ])("blocks %s", (cmd) => {
    expect(check(cmd)).not.toBeNull();
  });

  it("blocks a commit with login.txt staged", () => {
    expect(check('git commit -m "x"', [{ path: "login.txt", size: 10 }])?.reason).toContain("login.txt");
  });
  it.each([".env", ".env.local", "apps/.env.production"])("blocks a commit with %s staged", (path) => {
    expect(check('git commit -m "x"', [{ path, size: 10 }])).not.toBeNull();
  });
  it("blocks a commit with a staged file over 1 MB", () => {
    expect(check('git commit -m "x"', [{ path: "big.bin", size: MAX_STAGED_BYTES + 1 }])).not.toBeNull();
  });
});

describe("guard-bash: allowed", () => {
  it.each([
    "git status",
    "git status --short",
    "git add src/app/page.tsx",
    "git add src/a.ts src/b.ts",
    'git commit -m "feat: add . and -A handling"',
    'git commit -m "x" -m "-a"',
    "git commit --amend --no-edit",
    "git push -u origin feat/x",
    "git push origin feat/x",
    "git diff --cached --name-only",
    "gh pr view 12",
    "gh pr create --title x",
    "npm run db:seed",
    "npm run db:seed-volume",
    "npm run verify && npm run build",
    "supabase --version",
    'echo "git add -A"',
    "curl http://localhost:3000/login",
    "",
  ])("allows %s", (cmd) => {
    expect(check(cmd)).toBeNull();
  });

  it("allows a commit with clean staging, .env.example and small files", () => {
    const staged = [
      { path: ".env.example", size: 900 },
      { path: "src/a.ts", size: MAX_STAGED_BYTES },
    ];
    expect(check('git commit -m "x"', staged)).toBeNull();
  });
});

describe("splitSegments", () => {
  it("splits on operators outside quotes only", () => {
    expect(splitSegments('a && b; c | d "e;f"')).toEqual([["a"], ["b"], ["c"], ["d", "e;f"]]);
  });
});
