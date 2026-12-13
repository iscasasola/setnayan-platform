## 2026-12-08 · fix(guards): a ratchet guard started through a symlinked folder still runs

`isEntry` in `apps/web/scripts/lib/file-ratchet.mjs` now compares both paths with their symlinks followed. Node gives the entry module its real path but leaves `process.argv[1]` as typed. Started through a symlinked folder (a macOS `/tmp` worktree is one), a guard used to see two different paths, skip its check and exit 0 having checked nothing. CI was never affected, since it runs from a real path. Ship raised this on #8880. `lib/file-ratchet.test.ts` now runs `isEntry` through a symlinked folder. `lint-route-budget.mjs` (#8880) dropped its own `isMain`, which had the same flaw, and now uses the shared `isEntry`.

SPEC IMPACT: None. A local tooling fix; no rule, count or page changes.
