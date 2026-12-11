# Setnayan master plan: the new account runs THIS, in order (6 Dec 2026)

> Read with `HANDOFF-CONTINUE-2026-12-06.md`, which has the state, the PR table, the lane briefs and the traps.
> This file is the ORDER. Re-measure every line before acting: a plan is not evidence.
> Owner's goal: "anytime we add something… it connects properly, grouped properly, and automatically be
> designed to our correct design", with an easier way to decide, and nothing building away from the concept.

## ⭐ OWNER'S PRIORITY ORDER (6 Dec; this overrides the phase order below where they differ)

1. **FIRST: the App Store Connect submission of 1.0.1** (handoff § 8.3, `APP-STORE-LISTINGS-AUDIT-2026-12-06.md`). ✅ **SUBMITTED** (owner, 8 Dec: *"we already submitted app store 1.0.1"*). Release is Manual: once Apple approves, the owner presses Release.
   - It is HELD until the new Papic Challenges camera is LIVE: #8781 → #8785 → #8787 merge, one release, and `/api/health` serving that commit.
   - 6 Dec: the controller merged main into #8785 (conflicts resolved, `0cc9247d67`) and updated #8787. Both are `do-not-auto-merge`: merge them by hand once green, after #8781.
   - Then the owner drags in the header and iPad videos. Submit 1.0.1 together with the "Couples – weddings" Custom Product Page.
2. **THEN: the remaining builds:** Phase 1 PRs and the lanes (seat plan · Papic · Play Store · ads · offline · SEO/GEO · articles).
   - **Guided first login** (owner, 7 Dec: "a guided first login until they finish the event and create their first post story"): plan only, in `GUIDED-FIRST-LOGIN-PLAN-2026-12-07.md`. Q1–Q3 and the drawing (8 answers) approved 7 Dec; the build waits on the step record going live.
   - **Papic background sending, for the NEXT app version after 1.0.1** (owner, 7 Dec: "For the next"): plan only, in `PAPIC-BACKGROUND-SEND-NEXT-APP-VERSION-2026-12-07.md`. Native iOS/Android plugin; the owner OKs the plan before any build.
   - The ad videos joined this step on 6 Dec. The owner approved `AD-VIDEO-APPROACHES-2026-12-06.md` as recommended, and Wave 1 (12 videos × 2 ratios) is being built by the video session.
   - **The Event Ultra countdown video joined this step on 7 Dec** (owner, verbatim: *"step 2"*), built in its own cloud session. 60 photos → a silent 5-minute polaroid-collage countdown in 16:9 / 4:3 / 9:16, Fraunces numbers, rendered in the couple's browser on `lib/reel-render.ts`; opens 1 month before the event, file kept until the event day and sent to the booked lights-and-sounds supplier. Full rules: specs DECISION_LOG row 2026-12-07 "COUNTDOWN VIDEO".
2b. **THEN: the admin fix.** Owner, 6 Dec, verbatim: *"After all has been done, then the fix for admin can begin."*
   - It starts only once step 2 is finished, ad videos included.
   - The source is the admin design audit, #8800 (branch `audit/design-2026-12-06-admin`). Its P1s are:
     - the one confirm sheet, which about 40 admin callers inherit;
     - every danger moved under one "Account actions ▾";
     - honest reads: no ₱0, 0 or "Untitled event" when a read fails;
     - the 6 "Apply" buttons in force majeure;
     - speed: one `Promise.all` per screen (the layout makes 5 rounds, Payments about 14 serial reads).
   - The plan is written first, and nothing is built until the owner OKs it.
   - **Admin "find and help anyone" joined this step on 11 Dec** (owner, verbatim: *"schedule the build after host and supplier work"*). It is the FIRST admin build of this step.
     - What it is: a search box on `/admin/accounts` over the shipped read `searchAdminRecords` (people, shops, events, guests), plus the new controls on the three record pages.
     - Its drawing is approved, so it needs no further plan: PR #8983 (`build-sessions/admin-people-search-2026-12-11/`), owner 11 Dec: *"yes to all your recommendations"* (26 rulings).
     - Numbers (owner, 11 Dec): view-as ends after 30 minutes; one photo-space step adds 50 GB. Both read from settings.
     - Before it starts: check open PRs, and PR #8982 (the Door) must have landed or be folded in, because Check in and Undo now happen at once with Undo in the toast.
     - Opus builds it. Full rules: the three specs DECISION_LOG rows of 2026-12-11 (`b5075bb`, `23c930e`, `bea38d1`).
3. **THEN: document every change made:** the changelog fragments collected into CHANGELOG, the specs/DECISION_LOG rows, and STATUS.md refreshed, so the consolidation starts from a true record.
4. **THEN: the consolidation session** (Phase 2 onward).

## Owner design principles (6 Dec, they govern every phase)

- **IMPROVE, NEVER RECODE.** Where the data and logic are already coded properly, change ONLY the look code. Keep the queries, actions, routes, map links and anchors. A redesign is a look change on top of working code, not a rewrite. (Memory: `setnayan-improve-in-place-lose-no-mapping`.)
- **THE SIMPLEST WAY FOR EVERYBODY.** Every screen must look, feel and work in the simplest way, so it is easy to manage for a guest, a user, a host, a supplier and an admin alike. When choosing between two designs, pick the one with fewer steps, fewer buttons and fewer words.
- **K1 + K4 (locked; specs `ea85a906`):** one main button per screen, sheet or card · step by step, one thing at a time, the named main button at the thumb, "2 of 4", a back that keeps input, saves as it goes, fewest steps, ends on a clear result.
- **K5 (locked):** every screen size: bar phone 320–430 is the base · foldable closed ≥280 · foldable open = two panes, nothing across the fold · tablet = two panes · desktop = sidebar + full width · proof at 320 · 390 · fold-open · 1024 · 1280, light + dark.
- **NO PLACEHOLDERS, NO UNNEEDED TEXT.** Show only what the person needs to act or read: no placeholder copy, no explainer captions, no repeated labels, no "coming soon" filler, no hint text that restates the label. If a word doesn't help someone do the task, it goes. It should feel like a simple, clean app.

## The rules that hold in every phase

- **Batch build rule:**
  - collect changes, never fix mid-comment, ask "any more changes?" once;
  - one build per area; one owner per file; Ship alone regenerates generated files;
  - five checks per PR (drawing parity · nothing lost · nothing hard-coded · connections kept · 375 px light+dark visual), by the builder and by an independent check;
  - batch go-live on the controller's check, then ONE release, `/api/health`, and a live re-walk.
- **Fable draws and builds UI; Opus builds infra.** Builders never merge; no `--admin`.
- **The owner decides:** functions, money, legal wording, migrations (pinned to a blob SHA), every delete or merge of a page. Looks are the controller's call.
- **Design is SCREEN TEMPLATES.** Judge each template once (full · empty · failed read), never per account.
- **Every removal:** list → owner approves → tag a backup → remove → 301 redirect if it was a URL.
- **One area per release.**

## Phase 0 · Start (first 10 minutes)

1. Rename the session "Setnayan controller setup". Read the handoff § 0–§ 7.
2. Re-measure: `curl -sL https://setnayan.com/api/health`, the open PRs, `git ls-remote --heads origin 'audit/*'`.

## Phase 0b · Re-folder the Mac (owner, 6 Dec: "our local files is on icecasasola and not foldered properly making it mixed with the other folders of the macbook")

Run this FIRST on the new account, before any lane session starts, because every running session, the memory folder and the film server use the current paths.
- `~` is itself the stale repo checkout: `apps/`, `supabase/`, `node_modules` (1.4 GB), `.git` (805 MB, **6 worktrees registered**), about 20 old root docs and about 20 `.triage-*` / `.wt-*` scratch files. Loose project folders sit beside them: Setnayan-iOS, Setnayan-Native, setnayan-backups, setnayan-signing, setnayan-wt*, wt-*, setnayan-seal-plaques, papic-pax-pricing, plus icasa-erp, icasa-dealer-app and Tayo-App.
- The target: `~/Projects/Setnayan/{platform,specs,apps,private,backups,archive}` · `~/Projects/iCasa/` · `~/Projects/Tayo/`. The home folder keeps only the macOS folders.
- Order:
  1. For each of `~`'s 6 worktrees: push any unpushed branch, then remove the worktree.
  2. Retire the `~` checkout (its repo files and `.git`).
  3. Move `setnayan-signing` and `setnayan-migrate.env` UNOPENED into `private/`.
  4. Move the other project folders.
  5. LAST, with nothing running: move the live repo and the specs, copy the Claude memory folder to the new path's key, and fix `.claude/launch.json` and any absolute paths.
- Write `LOCAL-FILES.md` (what moved where). The owner approves the move list before step 2.

## Phase 1 · Finish what is in flight (gate: everything below is live, or parked with a reason)

- Merge on green, then ONE manual release (`gh workflow run deploy-prod.yml --ref main`; the cron is not firing):
  - #8781 and #8783, which have migration GOs pinned to blobs;
  - #8788 (**must be live before 24 Dec 08:00 Manila**);
  - #8797, #8789, #8791, #8792, #8805 and #8807 (booking-fee copy).
- #8779 seat plan B, then #8780 C (update with main, review, arm).
- #8785 and #8787 Papic, after #8781.
- #8795 review-stats: merge main in, Ship review, then the owner's migration GO.
- Lanes keep running from handoff § 8: seat plan · Papic camera · App Store/Play · ads · offline · SEO/GEO · articles. These do NOT wait for the phases below, but new screens follow DESIGN.md once it lands.

## Phase 2 · Consolidation checker (read-only, PLAN ONLY; gate: owner approves the verdicts)

- Brief: `DESIGN-PLAN-DRAFT-2026-12-06.md` § G.
- Inputs: the 8 audit reports (#8798–#8806, links, motion), `screens.generated.json`, Ugat, the admin pages.
- For every page and pop-up: KEEP · MERGE INTO · FORWARD-ONLY · DELETE, per template.
- Output: a draft `SITE.md` (URL · template · lane · verdict · redirect) plus the owner decision list.

## Phase 3 · The six files (gate: they exist in the repo, and CLAUDE.md imports them)

| File | From |
|---|---|
| `PRODUCT.md` (why: pillars · beliefs · journeys; every idea is checked against it first) | promote `docs/SETNAYAN_MASTER_BRIEF.md`; rival briefs go to `docs/history/` |
| `AGENTS.md` (lanes · who touches what · who merges · naming rules · THE BATCH BUILD RULE in full) | `BUILD_SESSIONS.md` + `docs/CONTROLLER_BRAIN.md` + `think-and-build` + handoff § 8 + the 5 batch-rule memory notes (handoff § 11 item 12) |
| `DESIGN.md` + `design/design-tokens.json` (W3C DTCG → generates `globals.css`) | HOUSE_DESIGN_STANDARD (specs repo + `~/.claude/skills`, which does NOT travel) → this repo becomes the master |
| `SITE.md` | Phase 2 output, generated afterwards |
| `docs/MAP.md` | how to read Ugat (`lib/ugat/graph.ts`, `screens.generated.json`) |
| `redirects.ts` | one list, replacing the 36 redirect stubs and the `next.config` entries |

Also: `CODEOWNERS` (folder → lane) and `docs/adr/` (new decisions; DECISION_LOG stays as history).

## Phase 4 · Switch on the guards (gate: each one fails a deliberately broken test PR)

- A new URL with no `SITE.md` row fails.
- Raw hex, `text-[Npx]`, hand-built scrims or aria-modals, and off-standard durations fail.
- A new loose root `.md` fails.
- The Ugat map check is already on.

## Phase 5 · Fix-once design wins and speed (gate: owner OKs the design plan; function questions E1–E10 answered)

- `DESIGN-PLAN-DRAFT` § A:
  - press token → Tap 100 / Release 280 Spring;
  - `PickMenu` and `InfoTip` meet K3;
  - rebuild `ConfirmDialog` and route every irreversible action through it;
  - one `ErrorState`/`ReadFailed`;
  - bell motion.
- § B speed: cache the public pages; batch the hub, couple and admin reads.
- § C: one main button per screen.

## Phase 6 · Folder layout (gate: every URL answers the same before and after)

Route groups `(public)` `(auth)` `(host)` `(supplier)` `(guest)` `(admin)`, plus `api/`, the sitemaps and `dev/`. `git mv`, one area per PR, Ship regenerates the map. Handoff § 11 item 15.

## Phase 7 · Remove what misleads (gate: owner approved each list)

- Duplicate pages (from SITE.md), with 301 redirects.
- Dead code via Knip: packages → exports → files.
- Stale root docs → `docs/history/`.
- Watch Search Console for weeks after removing public URLs.

## Phase 8 · Redraw the old-design templates (D lists: about 222 pages)

Fable draws each TEMPLATE; the owner sees it; one batch build per area; five checks; one release.

## Anytime, on the owner's OK · local drive cleanup (handoff § 11 item 14)

About 17 GB:
- the `shots-2026-10-*` folders;
- the old copies (check their branches are pushed first);
- the scratch folders.

Move `controller-2026-10-12/walk-runner/ctl/` into the repo BEFORE deleting that folder. Already done 6 Dec: the logs and the shoe-work cache.

## Decisions (answered 6 Dec on the owner's word: specs DECISION_LOG `63ce4ef9`)

- **ANSWERED:**
  - offline C stays LIMITED to 5 places (the 24 Nov ruling);
  - `/testw2walkcakes` is a test shop, so the owner flags `is_test_account` in admin;
  - this repo is the design master;
  - E1 at most 3 questions, then the price;
  - E2 remove the /pricing auto-tour;
  - E3 /suppliers shows the real verified cards;
  - E4 hide empty demo doors;
  - E5 drop the doors of 404ing routes, and show tradition pages only where the event has the tradition;
  - E6 one plan per lock card, read from the catalogue;
  - E7 the Event page door opens the guest view, and its stuck load gets fixed;
  - E8 one "Open my invitation" on guest dead ends;
  - E9 dark mode on every host route;
  - E10 admin dangers go under one "Account actions ▾" with the confirm sheet.
- **Still the owner's:**
  - the App Store header and iPad videos;
  - the Vercel "Needs Attention" badges (read the badge text);
  - the #8795 migration GO (after the Ship review);
  - the consolidation verdicts;
  - the local drive cleanup;
  - the one admin click on the test shop.
