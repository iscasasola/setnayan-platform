# Phase 0b · Re-folder the Mac: move list for the owner's approval (draft, 6 Dec 2026)

Measured 6 Dec. Nothing has moved yet. Target: `~/Projects/Setnayan/{platform,specs,apps,private,backups,archive}` · `~/Projects/iCasa/` · `~/Projects/Tayo/`.
The home folder keeps only the macOS folders and dot-config.

## Step 1 · `~`'s 6 worktrees (`~` is a stale checkout of setnayan-platform)

| Worktree | Branch | State | Action |
|---|---|---|---|
| `~/Setnayan-iOS` | detached `7032173fc6` (on origin/main) | 1 edit: `apps/mobile/ios/App/App.xcodeproj/project.pbxproj` | Save the edit as a patch in `archive/`, then remove the worktree. The live iOS project is `apps/mobile/ios` in the live repo. |
| `~/setnayan-wt-sec2b` | `claude/sec2b-event-private-details` (Jul 26) | NOT on origin; PR #3736 already MERGED; 18 uncommitted edits | Push as `backup/sec2b-wt-2026-12-06` (edits committed as WIP), then remove the worktree. |
| `~/wt-addons` | `claude/one-bill-for-a-shop` (Aug 29) | NOT on origin, no PR, clean | Push as `backup/one-bill-for-a-shop`, then remove the worktree. |
| `~/wt-papic-challenges` | `claude/papic-challenges-40lib` (Jul 23) | NOT on origin, no PR, clean | Push as `backup/papic-challenges-40lib`, then remove the worktree. |
| `~/wt-words` | `claude/the-doors-and-cards-speak-the-events-words` (Aug 27) | NOT on origin, no PR; 3 edits | Push as `backup/doors-and-cards-words` (edits committed as WIP), then remove the worktree. |

## Step 2 · Retire the `~` checkout (owner approves before this step)

Removed from `~`: `.git` (805 MB), `node_modules` (1.4 GB), `apps/` (782 MB), `packages/`, `supabase/`, `scripts/`, `src-tauri/`, `changelog.d/`, the repo's dot-files (`.github .githooks .gitignore .gitattributes .editorconfig .prettierrc .nvmrc .npmrc .lighthouserc.json .gitleaksignore .env.example .turbo`), the root files (`package.json pnpm-* turbo.json tsconfig.base.json LICENSE README.md catalog.json`), the ~20 old root docs (`CHANGELOG STATUS COWORK_INBOX DECISION_LOG ENGINEERING_BRIEF HANDOFF* OWNER_* REDESIGN_PLAN TASK_32_TRIAGE TRACKING_STATUS WHAT_IS_LEFT MERGE_WORKFLOW ADMIN_LOGS_GUIDE Image_Optimization_Plan`), and the scratch files (`.triage-*`, `.wt-*`, `.session-wts.txt`, `.merged-branches.txt`, `.branches-to-delete.txt`, `scan.py`, `serve-vis.cjs`, `visual.html`, `setnayan-deleted-branches-2026-09-04.txt`).
All of these first go to `~/Projects/Setnayan/archive/home-checkout-2026-12-06.tar` (minus `node_modules`), so nothing is lost.
**Kept:** `~/CLAUDE.md`, as the stale-checkout pointer, updated to the new path.

## Step 3 · Private (moved UNOPENED)

- `~/setnayan-signing` → `~/Projects/Setnayan/private/setnayan-signing`
- `~/setnayan-migrate.env` → `~/Projects/Setnayan/private/setnayan-migrate.env`
- Also proposed: `~/.recraft_api_key` stays where it is, because `~/.claude/settings.json` reads it.

## Step 4 · Other project folders

| From | To |
|---|---|
| `~/Setnayan-Native` (2.0 GB) | `~/Projects/Setnayan/apps/Setnayan-Native` |
| `~/setnayan-seal-plaques`, `~/papic-pax-pricing` | `~/Projects/Setnayan/archive/` |
| `~/setnayan-backups` | `~/Projects/Setnayan/backups/` |
| `~/setnayan-wt` (empty) | delete |
| `~/icasa-erp`, `~/icasa-dealer-app` | `~/Projects/iCasa/` |
| `~/Tayo-App` | `~/Projects/Tayo/` |
| `~/IMG_8481.jpeg` | `~/Pictures/` |

## Step 5 · LAST, with nothing running

- `~/Documents/Claude/Projects/setnayan-platform` → `~/Projects/Setnayan/platform`. Every registered worktree path is then fixed with `git worktree repair`.
- `~/Documents/Claude/Projects/Setnayan` (specs, 8.4 GB) → `~/Projects/Setnayan/specs`.
- Copy the Claude memory folder to the new path's key (`-Users-icecasasola-Projects-Setnayan-platform`).
- Fix the paths in `.claude/launch.json`, the CLAUDE.md files, the memory notes, and the skills that name `~/Documents/Claude/Projects/…`.
- ⚠ **This needs every session stopped, including this controller and the owner's film server (LAN :3464).** Run it only when the owner says filming is done.
- The rest of `~/Documents/Claude/Projects/` (shots-*, controller-*, walks: about 17 GB) is the separate "local drive cleanup" item; it waits for its own approval.

## Afterwards

Write `~/Projects/LOCAL-FILES.md`: what moved where, plus the filing rule.
