---
name: ship-round
description: Finish a round of work on izcool pass: verify, integration tests, build, browser check, Opus review, decision and roadmap updates, stage by path, commit, then ask the owner before pushing and opening the PR. Never merges. Use when a feature or fix is code-complete.
---

# ship-round

The definition of done in CLAUDE.md, as an ordered checklist. Stop and fix at the first failure.

1. **Branch**: not on `main`. Branch names `feat/...`, `fix/...`, `docs/...`, from `main`. One PR per round.
2. **Verify**: `npm run verify` (typecheck, lint, boundaries, unit tests).
3. **Integration**: `npm run test:integration` (test DB only; every test rolls back).
4. **Build**: `npm run build`. On `EPERM ... .next`: stop the server on port 3000, `cmd //c "attrib -R -P /S /D .next\*"`, delete `.next`, build again.
5. **Browser check**: for every changed screen, use the `browser-check` skill at 390 and 1280 px and look at the screenshots. Clean up test data with `test-data`.
6. **Review**: for a larger round, an Opus agent, read-only, runs `code-review` and `security-review` on the diff. Fix its blockers first. For redesigns also `design:accessibility-review`.
7. **Records**: a changed product rule gets the next D-number in `docs/DECISIONS.md` and the range is bumped in CLAUDE.md and AGENTS.md references. Update `docs/ROADMAP.md` (finished step, new step).
8. **Stage by path**: `git status --short`, then `git add <explicit paths>`. Never `git add -A` / `git add .` / `git commit -a` (the hook blocks them; `login.txt` lives in the root). Read the list; anything untracked you did not write stays out.
9. **Commit** as `izcoolpass` (local git config). Message: type(scope): summary, then the attribution trailer. Never force-push, never `--amend` a pushed commit.
10. **Ask the owner** before pushing the branch and before opening the PR. Wait for a yes.
11. After the yes: `git push -u origin <branch>`, `gh pr create` (PR body ends with the attribution line), then `gh pr checks <n>` until CI is green.
12. **Report** to the owner: what changed in plain words, what was verified (commands, screens, widths) and what was not, test data created or left, decisions waiting on them, the PR link. The owner merges. Claude never runs `gh pr merge`, and never pushes to `producao` (AGENTS.md).
