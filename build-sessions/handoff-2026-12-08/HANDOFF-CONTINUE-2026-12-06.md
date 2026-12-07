> ▶ **THE ORDER TO RUN EVERYTHING IS `MASTER-PLAN-2026-12-06.md` (same folder).** This file is the state and the detail; § 11 items 1–15 are folded into that plan's phases.

# HANDOFF — CONTINUE on the new account (written 2026-12-05 18:00Z / 6 Dec 02:00 Manila)

> Owner, 6 Dec: "keep going until it reaches 98% then we transfer and continue everything on a new account."
> The new controller reads THIS file first. ⚠ A handoff is not evidence. Re-measure every line before acting:
> `curl -sL https://setnayan.com/api/health` · `gh pr list --state open` · `gh run list --workflow deploy-prod.yml -L 5`.
> Copies: `build-sessions/HANDOFF-CONTINUE-2026-12-06.md` (main checkout, untracked) and `~/.setnayan-final-check/HANDOFF-CONTINUE-2026-12-06.md`.

## 0 · Who you are

- You are the **Main Controller**. Rename your session **"Setnayan controller setup"**, because peers address you by that name.
- **You own:**
  - SHIP reviews;
  - merges for PRs labelled `do-not-auto-merge`, after review;
  - recording the owner's migration GOs, pinned to a blob SHA;
  - manual releases;
  - archiving sessions;
  - relaying owner decisions.
- Builders hand over and never merge. **Exception:** "Cale-Ice seat plan arrangement" (local) owns merging #8775, #8776, #8779, #8780 and #8784.
- **The phase is PLAN ONLY for design** (owner, 6 Dec: "we only plan now… we do not change them instantly"). Audits report; nothing from them gets built until the owner approves the plan.

## 1 · Live state (at 18:00Z)

- **Live:** `6a3d507`. Released by a manual `workflow_dispatch` at 16:54Z, and live from 17:15Z. That release contained #8776, #8775 (its migration `20271377659809` applied), #8784, #8764, #8777, #8782 and #8222.
- 🛑 **THE SCHEDULED RELEASE IS NOT FIRING.** `deploy-prod` cron `'7 */2 * * *'` hasn't run since 13:11Z. Release by hand after merges:
  `gh workflow run deploy-prod.yml --ref main`
  The Vercel build takes about 13 minutes after the run ends, so watch `/api/health`.
- **The whole queue is gated on [#8794](https://github.com/iscasasola/setnayan-platform/pull/8794)** (a DB test date fix).
  - Since 6 Dec Manila, DB replay shard 4 is red on EVERY PR: an event on fixed `2026-12-12` plus a quote valid for today + 7 hits `VALID_UNTIL_AFTER_THE_EVENT`.
  - #8794 fixes both offending files. The controller added `a-masked-coordinator…` in commit `028d1dc168`.
  - **After #8794 merges:** run `gh pr update-branch` on #8781, #8783, #8788 and #8797. A re-run reuses the OLD merge ref, so it doesn't pick up the fix. A watcher for this (bg `bcb1zy7sj`) was running in the old session; it does NOT carry over, so do it by hand.
  - Then cut ONE manual release.

## 2 · Open PRs and exactly what each needs

| PR | State | Next action / owner |
|---|---|---|
| #8794 test date fix | armed | Merges on green. It unblocks everything. |
| #8797 21 DB tests float their dates (from session "DB tests: stop hard-coding…", done) | armed | Merges after #8794; update-branch it. |
| #8783 🟠→✅ offline stamps grants **[migration]** | armed; SHIP done; owner GO pinned to blob `256c4e9c64ec781ab00b19ef961cb865bbfee5a3` | update-branch after #8794. If the blob changes, the GO is void. |
| #8781 Papic challenge copy + `clip_seconds` **[migration]** | armed; SHIP done; **owner GO 6 Dec pinned to blob `191b73bcc1877259fd75da83c56c1492f3528cea`** | update-branch after #8794. |
| #8788 Help + Journal answers-first (carries the **article 8 fix**: two-step sign-up) | armed; SHIP done; Ship regenerated `screens.generated.json` | **Must be LIVE before 24 Dec 08:00 Manila.** Also blocked by the main-wide red "no rail row opens a tool" (unit tests 2/3). If that's still red, fix it on main. |
| #8779 venue parts B | armed by Cale-Ice | Cale-Ice runs update-branch after #8794 and merges. |
| #8780 venue parts C | draft | After B: the builder merges main in (merge commit, NOT rebase); Cale-Ice merges. |
| #8790 Auto arrange fits a big hall | draft | Owner decision (via controller): keep the walkway-from-wall change; open it after B merges and merge main in. |
| #8765 offline C (the phone) | do-not-auto-merge | Builder "Rebase supplier offline engine (#8284) onto main" (cloud) has the plan. 🟠 **Owner decision at hand-over:** C turns offline ON for every user with no flag, which conflicts with the 24 Nov ruling (offline LIMITED to 5 places, staged). It also carries 2 review notes (unit test for `couplesWordsForBookingRefusal`; the admin-client `auth.uid()` holder exemption). |
| #8785 Papic guest camera + board | **DIRTY** (conflict) | Builder "Build the approved Papic camera + challenges UI" (local) merges main in, then hands over. Then SHIP review. |
| #8787 host challenge tiles | stacked on #8785 | Held. Review it after #8785 lands. |
| #8789 / #8791 / #8792 Papic looks (1 migration in #8789) | armed by their own session | Clear after #8794. |
| #8793 Meta ads server events | armed | Clears after #8794. |
| #8795 fraud ban-and-wipe refresh **[migration]** | do-not-auto-merge | Needs SHIP review, then 🟠 owner migration GO pinned to a blob. |
| #8796 schema snapshot (automatic) | armed | — |
| #8798 / #8799 / #8800 design audits | draft, never merge | Reports. See § 4. |
| #8289 Supnayan iPhone shell | parked | Don't touch. |

Specs repo: **[Setnayan-specs#73](https://github.com/iscasasola/Setnayan-specs/pull/73)** (table prints rulings) is mergeable and waiting on the controller to merge. #74 is the Articles-like-Reddit drawing (approved).

## 3 · Sessions that must keep running (re-check with ListAgents / list_sessions)

**Local (this Mac):**
- **Cale-Ice seat plan arrangement:** owns seat-plan merges (B → C → Auto arrange #8790). Confirmed #8776 and #8775 LIVE. #8784 still needs a signed-in supplier check (Spaces › ＋ › Read a floor plan).
- **Seat plan People step walkthrough results:** #8777 is merged and live. It only needs to check the hub on `ana-ben-2` (Gerald) and prune `wt-seat-walk`. It was told NOT to self-deploy.
- **SEO, GEO, and site searchability:** #8782 merged. Left: confirm `/sitemap-vendors.xml` has 0 test shops, and IndexNow run 47536393121. 🟠 Google Business Profile and Smart App Banner are "not now".
- **Build the approved Papic camera + challenges UI:** fix #8785's conflict.
- **Papic themes inventory**, **Papic challenges UX redesign** (with the child "Build the approved Papic challenge list rewrite"): their PRs are above.
- **Repair the staging copy (final-check)** (`local_76469108…`, started 6 Dec): see § 5. It reports to the controller.
- **Setnayan app store listings audit**, **Setnayan platform handoff continuation**: status unknown; ask them.
- **Seat plan: Undo toast…** (#8778 live): archive refused, because it had live work. Archive it from the sidebar.

**Cloud (they can't message you; read their PR bodies or pushed files):**
- **Design audit 1/6–6/6:** public (#8798 ✅), guest (#8799 ✅), admin (#8800 ✅), couple, supplier, coordinator + team (still running). Reports go to `build-sessions/design-audit-2026-12-06/<area>.md` on branch `audit/design-2026-12-06-<area>`.
- **Checker: every link and button (read-only)** → branch `audit/links-buttons-2026-12-06`.
- **Checker: is everything animated? (read-only)** → branch `audit/motion-coverage-2026-12-06`.
- **Articles like Reddit · Stage 1** (`task_83dfed62`): it only reads and plans until #8788 merges, then builds Stage 1 (one PR, do-not-auto-merge, hand-over). Stages 2–5 follow later (brief: branch `claude/laughing-einstein-n1trlr` → `build-sessions/articles-reddit-build-brief.md`; drawing: specs PR #74).
- **Build: seat plan six venue parts (Cale-Ice)**: B and C builder; it must not touch #8779's label or auto-merge.
- **Build: Read a floor plan into Spaces**: #8784 is live.
- **Rebase supplier offline engine (#8284) onto main**: builds #8765 (C).
- **Help + Journal: answers first**: #8788 is handed over.
- **Make Auto arrange fit a big hall's tables**: #8790 (see § 2).
- **December articles (#8275) vs planned articles**: pushed the briefs; done.
- **Facebook ads strategy for suppliers**, **Fable: draw the admin Articles desk (F7)**: status unknown.
- **Archive these (done)** from the sidebar (the controller can't archive cloud sessions):
  - PR #8222 bundle size fix;
  - Venue blueprint upload → rooms in Spaces;
  - Build: table prints tent fold + VIP premium;
  - PR #8291 duplicate removal;
  - probably Fix 3 bugs (#8284) and Check: supplier offline engine (#8284).

## 4 · The design plan (PLAN ONLY, owner, 6 Dec)

- The owner wants **all six audits in before any plan.** Then write ONE plan with:
  1. **look-only fixes** by area, one builder per area with no file overlap (the owner's 20 Nov rule: looks are the controller's call, functions are his);
  2. **old-design pages** for Fable to redraw (the public audit found 30 of 77);
  3. **function changes**, batched for the owner (for example `/pricing/plan` asks 13 questions before a price; an auto tour covers `/pricing`; `/suppliers` shows no suppliers; `/sample` 404s);
  4. **the speed fix**: public pages are sent `no-store`, so 76 of 77 are slower than 0.7 s.
- Fold in the link + button and motion-coverage reports.
- **Nothing is built until the owner approves the plan.**
- The audits need signed-in access. Use the STAGING copy (§ 5), not live passwords. Hand each checker ONLY its own row of `accounts.local.json`, plus the bypass URL, privately.

## 5 · Staging copy (`final-check`)

- Supabase branch `meqimglsccdsizwxydbn` (child of prod `njrupjnvkjkitfctetvi`). It bills about **$0.32/day**, has existed since 24 Nov, and its status is `MIGRATIONS_FAILED`.
- **What happened on 25 Nov:**
  - the seed DID run (10 sign-ins, 9 events, 1,056 guests);
  - **but the passwords were lost** when the `staging-run` worktree was deleted;
  - migrations still failed on copy-only privilege differences (`migration-run-4.txt` exit 1);
  - main has since added about 57 migrations;
  - the preview is old (`bd86936`).
- **The repair session** "Repair the staging copy (final-check) for the checkers" (local `local_76469108-8b7e-4c89-ab42-0282b958f34b`, branch prefix `staging-repair`) does all of it:
  - aligns the ACLs;
  - applies every missing migration (`migration-run-5.txt`);
  - re-copies the catalogue;
  - resets the 10 passwords and saves them to `~/.setnayan-final-check/accounts.local.json` (mode 600), which survives worktree cleanup;
  - moves the preview to today's main;
  - proves the locks;
  - opens a kit PR.
- If it needs the owner's one DB-password pop-up, tell him FIRST where to get it: https://supabase.com/dashboard/project/meqimglsccdsizwxydbn/settings/database → **Reset database password**. It's the staging copy only. If the page shows `njrupjnvkjkitfctetvi`, STOP: that's live.
- Tools and the full procedure: `~/.setnayan-final-check/HANDOFF-CONTINUE-2026-11-25.md` § 2, 3.0 and 3.9.
- **Delete the branch when the audits are done**, with the owner's yes.

## 6 · Owner decisions waiting (🟠)

1. **#8765 offline C:** everyone-on, no flag, versus the 24 Nov 5-places limit. Decide at hand-over.
2. **#8795 fraud migration GO**, after SHIP review.
3. **Vercel env vars "Needs Attention"** (META_PAGE_ACCESS_TOKEN, RECRAFT, OPENAI, CLOUDFLARE_TURN_API_TOKEN, SENTRY_AUTH_TOKEN, RESEND, IG_APP_SECRET): he was asked to hover a badge and say what it says. Likely "mark Sensitive", or possibly "rotate". Never ask him for the values.
4. **The design plan,** once all audits are in.

## 7 · Traps hit this session (6 Dec)

- **A blanket checklist sent to every session caused a builder to re-add a label** the merge-owner had removed. Always exempt merge-owners, and never re-add a label someone else removed.
- **Cloud SendMessage can be held for approval and dropped.** Cloud sessions reply only through PR bodies or pushed files; the owner pastes their replies here.
- **A cloud session's `/tmp` is unreachable.** Ask it to commit the file to a branch.
- **zsh:** `"$C:refs/…"` breaks (`:r` modifier). Write `"${C}:refs/…"`.
- **`curl https://setnayan.com/api/health` without `-L` returns "Redirecting…".**
- **A BLOCKED PR with all checks green** needs a new head (an empty commit via `git commit-tree` and push). A migration GO pinned to a BLOB survives that.
- **The archive tool reaches local sessions only.** The owner archives cloud sessions from the sidebar.
- **`gh run rerun` reuses the old merge ref.** Use `gh pr update-branch` to pick up a fix that landed on main.

## 8 · RESTART BRIEFS: one new session per workstream on the new account

**Why:** cloud sessions belong to the OLD account. The new account can't message them or see them report. Local sessions stay on this Mac, but treat them as finished, too.
**How:** the new controller starts ONE session per lane below, LOCAL or CLOUD as marked. Paste the lane's brief. Every brief begins with the line below.

> Read `build-sessions/HANDOFF-CONTINUE-2026-12-06.md` (main checkout, untracked; copy at
> `~/.setnayan-final-check/`) and the repo `CLAUDE.md`. Re-measure before acting (`gh pr view`, `curl -sL
> https://setnayan.com/api/health`). Builders never merge and never arm auto-merge: they hand over with a `STATUS:
> handed-over` PR comment. Merge commits only: no rebase, no force-push. Report to the session named "Setnayan controller
> setup" (local: SendMessage; cloud: under "## Controller status" in your PR body).

### 8.1 · SEAT PLAN, LOCAL (replaces "Cale-Ice seat plan arrangement")
- **You own seat-plan merges:**
  - after #8794 merges, run `gh pr update-branch 8779` and let B merge;
  - then C (#8780): merge main in, check the screenshots against specs #68, then merge;
  - then Auto arrange (#8790): keep the owner-approved walkway-from-wall change; open it after B, merge main in, merge.
- Confirm LIVE on `ana-ben-2` and the Cale-Ice test event at 375 and desktop.
- **Open check:** #8784 (Read a floor plan) on a signed-in supplier: Spaces › ＋ › Read a floor plan. Use a staging account (§ 5) when one exists.
- Also: guest seat-map #8777 is LIVE; check the hub on `ana-ben-2` (guest Gerald) and the 3D camera follow.

### 8.2 · PAPIC CAMERA + CHALLENGES, LOCAL
- **#8785 is DIRTY:** merge main in, get it green, hand over. The controller reviews #8785, then #8787 (stacked on it).
- #8781 (copy rewrite + clip_seconds): owner GO pinned to blob `191b73bc…`. It only needs #8794, then update-branch.
- #8789, #8791, #8792 (Papic looks, one roll; one migration in #8789): armed; they clear after #8794. If #8789 has a `do-not-auto-merge` label or needs a GO, raise it to the controller.
- When the new camera skin is LIVE, tell the controller: **App Store 1.0.1 is held until then** (§ 8.3). ✅ **1.0.1 SUBMITTED** (owner, 8 Dec).
- ✅ **The Papic camera fix (#8832, live `ef49658`) is confirmed on the owner's iPhone** (owner, 8 Dec: *"papic ok"*).
- Owner rules: Papic looks are true roles, zero setup (memory `papic-looks-true-roles-zero-setup`); every challenge names its format (Photo, or Snippet + N s).

### 8.3 · APP STORE + GOOGLE PLAY, LOCAL ("Apple Build"; it needs Xcode and this Mac)
- **iOS 1.0** is LIVE (id6780765007, released 1 Dec).
- ✅ **1.0.1 SUBMITTED** (owner, 8 Dec: *"we already submitted app store 1.0.1"*); release is Manual, the owner presses Release after approval. Was: **1.0.1 is prepared and HELD** until the new Challenges camera skin is live in prod (owner, 5 Dec). Then the owner drags in the header and iPad videos, and 1.0.1 is submitted together with the Couples page.
- **Store screenshots** wait until the new event dashboard and My Home are live, then the whole set is retaken in one go. Cover: setnayan.com/cale-ice.
- **Next after that:** build 11 (1.1) adds supplier plan subscriptions and SetnayanIAP/4, then un-park #8289.
- **Android:** code is Play-ready (#8627). The signed .aab comes from build-android run 46652051952, whose artifact expires about 31 Dec, so re-run it on main if needed. The Play Console is a personal account: identity review → phone check → create app → closed test with 12+ testers × 14 days. Listing: `build-sessions/PLAY-STORE-LISTING-2026-12-01.md`.
- The "Setnayan app store listings audit" session's findings: ask the owner for them, or re-run its audit.

### 8.4 · ADS + FACEBOOK, CLOUD
- **#8793** (Meta learns which ads bring sign-ups, server events only): armed; it clears after #8794. Confirm the privacy check rule (no pixel, CAPI or custom audiences without one) is satisfied in the PR body before it merges. If it isn't, flag it to the controller.
- **#8567** (in-admin Meta ads, DORMANT, [migration] `20271369578376`): waits for the owner's GO. The ₱30,000 admin-editable cap counts spend + 12% VAT; split 50/30/20; 2–3 ads at once; never call the real ad account except with PAUSED ads; test in Meta's sandbox.
- **Supplier post series** (~20 posts) goes into `social_evergreen_items` once the owner approves it. Nothing shows until the Meta app is switched to Live (an owner step).
- **The "Facebook ads strategy for suppliers" session's output:** find its artifact or PR and summarise it to the controller.

### 8.5 · SUPPLIER OFFLINE, CLOUD
- **Owner ruling, 24 Nov:** offline is LIMITED to 5 places (guests at the venue; supplier on the day; supplier at an expo; couple at an expo; coordinator on the day). Read-only elsewhere. Staged.
- **State:** the A engine (#8284) is LIVE and B (#8764) is LIVE. #8783 (grants) has its GO pinned to blob `256c4e9c…` and needs only #8794, then update-branch.
- **C (#8765), the phone:**
  - merge main in (no rebase);
  - full preflight;
  - add a unit test for `couplesWordsForBookingRefusal` / `isDateHeldRefusal`;
  - on the phone walk, check the holder can still book through a door that writes with the admin client (the trigger exempts the holder by `auth.uid()`);
  - hand over, with the first line of the hand-over saying **"merging C turns offline on for every user with no flag"**.
  - 🟠 The owner decides that against the 5-places ruling. Don't merge.

### 8.6 · SEO / GEO, LOCAL
- #8762, #8767, #8773 and #8782 are LIVE.
- Confirm `/sitemap-vendors.xml` lists 0 test shops.
- Confirm IndexNow run 47536393121 says "IndexNow accepted".
- 🟠 Not now (owner): Google Business Profile, Smart App Banner.
- Search Console and Bing are already verified; don't redo them.
- Next idea, only if the owner asks: the public audit's P1, **public pages sent `no-store`** (76 of 77 slower than 0.7 s). That's SEO-relevant, but it waits for the design plan approval (§ 4).

### 8.7 · ARTICLES + HELP, CLOUD
- **#8788** (answers first; carries the article 8 fix): must be LIVE before **24 Dec 08:00 Manila**. Blocked by #8794 and by the main-wide red "no rail row opens a tool" (unit tests 2/3). Fix that red on main if no one else has.
- **Articles like Reddit:**
  - Stage 1 builds after #8788 merges: one PR, `do-not-auto-merge`, hand-over.
  - Stages 2–5 follow in order. Brief: `git show origin/claude/laughing-einstein-n1trlr:build-sessions/articles-reddit-build-brief.md`. Drawing: specs PR #74.
  - Owner items for Stage 1: the rate-limit numbers in `platform_settings`, and who reviews held comments and how soon.

### 8.8 · DESIGN AUDIT → PLAN, CLOUD × up to 8 (PLAN ONLY)
- Re-read the 3 finished audit reports: public #8798, guest #8799, admin #8800.
- Re-start the unfinished ones, one cloud session each, with the original brief. The text is in the old controller transcript; rebuild it from § 4 if needed:
  - couple;
  - supplier;
  - coordinator + team;
  - the links + buttons checker (branch `audit/links-buttons-2026-12-06`);
  - the motion-coverage checker (`audit/motion-coverage-2026-12-06`).
- Signed-in pages use the STAGING copy (§ 5) and its per-checker sign-ins.
- **Output:** ONE plan for the owner (look-only fixes by area · Fable redraws · function changes for him · speed fix). **No builds until he approves.**

### 8.9 · STAGING REPAIR, LOCAL (needs this Mac's Supabase and Vercel sign-ins)
- Continue § 5 from wherever the repair session got to. Its branch prefix is `staging-repair`; its log is `~/.setnayan-final-check/migration-run-5.txt`.
- Never write to `njrupjnvkjkitfctetvi`.

## 9 · Queued (owner, 6 Dec): CONSOLIDATION CHECKER, to start AFTER every audit and checker is done
Brief: `build-sessions/DESIGN-PLAN-DRAFT-2026-12-06.md` § G. The compiled design plan draft is the same file (§ A–F). Finish compiling the supplier and team audits and the 2 checkers into it, start the consolidation checker, then hand the owner ONE plan. PLAN ONLY.

## 10 · Last reports before the switch (18:40Z)
- **Cale-Ice:**
  - #8779 B is armed, with main (and #8794) merged in at `9ab9e579df`; CI was 19 green / 12 running / 0 failed; screenshots pass.
  - #8780 C: draft, not reviewed. When B merges: update C with main, review its shots 1–14 against the v4 drawing, remove the hold label, arm auto-merge, then check B and C live on `/dashboard/<event>/seating`.
  - #8784 is live but has never been checked as a supplier.
- **Held, NOT delivered** (permission-mode mismatch): the save-and-report message to "Migration: callable review-stats refresh" (#8795), "Setnayan platform handoff continuation" and "Drawings: self-links and Papic move form". The owner opens those three and asks them to commit, push and report, or the new account reads their branches directly.
- **Seat-map session:** #8777 is LIVE (merge `1b2b8968b` is in `6a3d507`) and its worktree is pruned. **NOT done:** the live check of Gerald's `ana-ben-2` hub ("Your table" map, 3D camera follow, the camera above the arch, the YOU pin).
- **#8794 was still OPEN at 18:42Z.** Cale-Ice's line says "main (with #8794)", but #8794 itself hadn't merged. Re-measure.
- **Papic clips in the event look:**
  - branch `claude/papic-clips-play-in-the-look` @ `c6df4d9f10`; no PR yet;
  - next: after #8789, #8791 and #8792 merge, bring origin/main in with a MERGE (not a rebase, house rule), then open the PR;
  - notes: `side-session-notes/…/clip-looks-everywhere.md`.
- **App Store audit:** findings are in `build-sessions/APP-STORE-LISTINGS-AUDIT-2026-12-06.md`. 1.0.1 was HELD until the Papic Challenges camera (#8785, #8787) went live; ✅ **SUBMITTED** (owner, 8 Dec). Then the owner adds the header and iPad videos, and 1.0.1 is submitted together with the Couples page.
- **Challenge-list rewrite:** #8781 @ `23bbe50ce9`, the same head the owner's GO was given on (blob `191b73bc…`).
- **Papic controller ("Papic challenges UX redesign"):**
  - #8785 (A, `claude/papic-camera-ui-97d2c0`) has local CI fixes at `9702658750`;
  - #8787 (C, `claude/papic-host-challenge-tiles`) is at `0568a66cff`, 6 commits ahead plus 3 uncommitted files (the owner's 5 film-build bugs, in progress); the build session was told to commit and push both, with a WIP label if half done;
  - next: once #8781 merges, merge main into A, regenerate exposure (one `clip_seconds` line), merge A into C, get CI green, then merge #8785 and #8787. Ping the App Store lane at merge and again at live.
  - ⚠ **The owner is filming from the local film server tonight (LAN :3464). LEAVE IT RUNNING.** Never kill it.
- **SEO:**
  - all 4 PRs are merged and live; worktrees pruned; IndexNow accepted 5 pages (HTTP 200).
  - `testnayanw1lights` and `setnaprod` are out of the sitemap.
  - 🟠 **`/testw2walkcakes` is still in the sitemap:** its owner account isn't flagged `is_test_account`. The owner either flags it in admin (a prod write) or says it's a real shop. Its Google temporary removal is already processing.
- **Papic themes / looks:** #8789, #8791 and #8792 are armed and their worktrees are clean. Their only reds are DB replay 4/10 and the "typecheck + lint" roll-up gate.
  - **Correction to its suggested next step:** do NOT extend #8794. It ALREADY includes `a-masked-coordinator-reads-no-amount-by-any-route` (controller commit `028d1dc168`), and #8797 floats the other 21 files.
  - The "typecheck + lint" red is the roll-up gate repeating db-replay's failure (seen the same way on #8781), not a timeout.
  - Fix: after #8794 merges, merge main into `claude/papic-looks-true-roles`, then `…sight`, then `…one-roll` (or `gh pr update-branch`), in that stack order.
  - The clip-colour session (`claude/papic-clips-play-in-the-look`) waits on these.
- ✅ **STAGING REPAIRED** (7 of 9 steps):
  - ledger 2069/2069 · ACL diff 0 · catalogue 19 tables copied · **10/10 sign-ins restored** (in `~/.setnayan-final-check/accounts.local.json`, mode 600) · preview READY at `6a3d507` · no DB-password pop-up needed;
  - kit PR [#8805](https://github.com/iscasasola/setnayan-platform/pull/8805) is armed;
  - **left:** the chat-sink and photo-upload lock checks need a signed-in browser;
  - full status: `~/.setnayan-final-check/STAGING-REPAIR-STATUS-2026-12-06.md`;
  - **the audits that need sign-in (supplier, the consolidation checker, any re-runs) now use this,** with each checker getting only its own row plus the bypass URL, privately.
- **Papic camera builder:**
  - #8785 local `990a0a144f` (pushed head `aa2e3cf67c`); #8787 local `bf735b3483` (pushed head `1dcdbef5ff`). The local commits are NOT on the PR branches, by the Papic controller's order (no push until #8781 merges).
  - ⚠ #8785's worktree is in a TEMP scratchpad (`/private/tmp/…/scratchpad/wtA`), so the controller pushed safety copies: **`backup/papic-camera-ui-2026-12-06`** and **`backup/papic-host-challenge-tiles-2026-12-06`**. If the worktree is gone, restore from those.
  - Next: zoom pill track, board sheet motion, backdrop dim/blur, typecheck, then the post-#8781 merge and push.
  - Hand-over: `papic-builder-handover-2026-12-06.md` in the Papic controller's notes folder.
- **Papic controller (latest):**
  - camera branches are PUSHED: #8785 @ `990a0a144f`, #8787 @ `bf735b3483`. They carry the CI fixes and film bugs 1–2, fixed but not phone-verified.
  - Open: bug 3 (zoom track overridden), bug 4 (the board must rise from the bottom), bug 5 (backdrop dim/blur).
  - #8785 still needs main merged in after #8781, then the exposure regen.
  - Both PR bodies have a Controller status block.

### § 10 additions (late 6 Dec)
- **Seat plan (Cale-Ice):** #8779 did NOT merge (Cale-Ice reported it merged; measured OPEN). It failed DB replay 4/10 on the old VALID_UNTIL date bug. Updated with main at about 19:00Z; auto-merge is still armed. After it merges: update #8780 (C) with main, review it, and arm it.
- **Ship controller SAVED:** everything it shipped on 5–6 Dec is merged and live (#8763 #8766 #8768 #8769 #8770 #8771 #8778 #8222 #8297 #8266 #8284 #8275). Specs log: Setnayan-specs main 397f0587. #8794 merged at 18:45Z. Next: #8797, then merge main into #8795, then a Ship review and the owner's migration GO. #8289 stays parked.
- **Disk cleanup done:** I removed the worktrees for #8797, #8805, papic-clips-play-in-the-look (pushed, no PR) and the two detached ones. Every branch is on origin; recreate a worktree with `git worktree add`.
- **Owner rule for design (6 Dec):** "we are creating screen templates for users… they will adapt to the templates we designed." So audits and the consolidation checker work per TEMPLATE, never per account or per event. See DESIGN-PLAN-DRAFT § G.
- **Supplier design audit LANDED: #8806** (47 of 78 old-design pages · 20 P1). **All 6 design audits and both checkers have now pushed, so § 9's consolidation checker is cleared to start on the new account.** First copy fix to make: the booking-fee sentence in `lib/findable-shop.ts` (a brand breach).
- **#8807** booking-fee sentence removed from the couple-facing Not verified ⓘ. Auto-merge armed; goes live at the next release.

## § 11 · THE FILING SYSTEM: the new account's first build list (owner 6 Dec; PLAN, then build)

Owner's goal: "anytime we add something… it connects properly, grouped properly, and automatically be designed to our correct design." Order: run the consolidation checker (§ 9) first, because it produces SITE.md. Then:
1. **`AGENTS.md`** (root, the open standard; CLAUDE.md points to it). Merge `BUILD_SESSIONS.md`, `docs/CONTROLLER_BRAIN.md`, `.claude/skills/think-and-build` and the § 8 briefs into it: lanes · what each may touch · who merges · naming rules.
2. **`DESIGN.md` + `design-tokens.json`** (W3C DTCG 2025.10 format, which generates the `globals.css` variables). Bring HOUSE_DESIGN_STANDARD into the repo as the MASTER copy (today it is only in the specs repo and in `~/.claude/skills`, which does not travel between accounts).
3. **The map stays Ugat** (`lib/ugat/graph.ts` + `screens.generated.json`) and gets a short `docs/MAP.md`.
4. **`SITE.md`, generated:** one row per URL: template · lane · verdict (keep / merge / forward / delete) · redirect target. **CI fails a new URL that has no row.**
5. **`redirects.ts`:** the one list of every old URL → new URL. 301, one-to-one, no chains, never everything to the homepage. Replaces the 36 redirect stubs.
6. **Four route groups = four templates:** `(public)` · `(app)` · `(admin)` · `(guest)`, where each layout IS the template. Route groups do not change URLs.
7. **`CODEOWNERS`:** each folder → its lane.
8. **`docs/adr/`:** new decisions as short records (accepted or replaced), with DECISION_LOG kept as the history.
9. **Design guard in CI:** blocks raw hex, `text-[Npx]`, hand-built scrims or aria-modals, and off-standard durations.
10. **Safe cleanup:** inventory → check use (visits, Search Console, links in the app, links already sent in emails) → owner approves every delete and merge → 301 redirects → one area per release → watch Search Console for a few weeks → Knip for dead code (packages, then exports, then files), one area per PR → tag a backup before each batch.
11. **Remove what misleads** (owner, 6 Dec):
   - (a) duplicate pages: two `SITE.md` rows with the same job → merge or delete. Build on Ugat's `duplicate` and `one-home` baselines.
   - (b) dead code via Knip.
   - (c) stale docs: move every superseded root `.md` (`WHAT_IS_LEFT*`, `HANDOFF*`, `HANDOVER.md`, `REDESIGN_PLAN.md`, `TASK_32_TRIAGE.md`, `WHATS_NEXT_*`, `Live_Studio_*`, …) into `docs/history/`, each stamped "Replaced by X on date". Only living files stay at the root. CI blocks a new loose root `.md`.
   - Every removal goes: list → owner approves → tag a backup → remove.
12. **The BATCH BUILD RULE goes into `AGENTS.md`** ("How things get built, checked and go live"). Today it lives only in memory on the old Mac (`collect-changes-into-the-prototype-then-one-build`, `combine-builds-no-duplicate-code`, `four-checks-before-every-ship`, `setnayan-checked-batches-go-live`, `github-ship-controller-20-nov`) and in the specs repo's `BUILD_RULES.md`. Write it in full:
   - collect changes, never fix mid-comment; ask "any more changes?" once; one build per area;
   - Fable draws (and builds UI), Opus builds infra; one owner per file; Ship alone regenerates generated files;
   - five checks per PR (drawing parity · nothing lost · nothing hard-coded · connections kept · 375 px light+dark visual), by the builder AND an independent check;
   - batch go-live on the controller's check (CI green on the head · preflight · two testers "FIT TO GO LIVE" · faults re-checked · reports read) → auto-merge → ONE release → `/api/health` → live re-walk → tell the owner;
   - exceptions: live faults ship alone on his go; migrations, NEW money rules, legal wording and open questions stay his.
   - The full chain for anything new: lane (AGENTS) → template (SITE) → rules (DESIGN) → map (Ugat) → batch → five checks → release.
13. **`PRODUCT.md`: the one "why" file** (owner, 6 Dec: "understand what our website is about… avoid building away from our design and concept… easier decision making"). Promote `docs/SETNAYAN_MASTER_BRIEF.md` (993 lines, updated 4 Dec: pillars · philosophy · house beliefs · every role's journey · design template) to the root `PRODUCT.md`. Move the rival briefs (`SETNAYAN-BRIEF-FOR-CLAUDE-CHAT-2026-12-01`, `SETNAYAN-PLANNING-BRIEF-2026-11-19`, `ENGINEERING_BRIEF.md`, the dated corpus briefs) to `docs/history/`. AGENTS.md rule: every new idea is checked against PRODUCT.md's house beliefs first. The six files: PRODUCT → AGENTS → DESIGN → SITE → MAP → redirects.
14. **Local drive cleanup** (measured 6 Dec, home folder 135 GB, about 17 GB removable). Same order: list → owner approves → back up anything unique → delete.
   - `~/Documents/Claude/Projects/shots-2026-10-*`: 5.7 GB of old walk screenshots.
   - `Setnayan-code`: 1.9 GB, a plain copy from Aug.
   - `Setnayan-carmina-seat-wt`, `corpus-pe-1113`, `corpus-sidebar-wt`: clean git copies, 3.4 GB. Check each one's branch is pushed first.
   - `wt-perf-scratch`, `controller-2026-10-08`, `wip-backup-2026-10-23-0016`: about 1 GB.
   - `controller-2026-10-12`: 3.5 GB. ⚠ MOVE `walk-runner/ctl/` (the Ship scripts) into the repo first.
   - 238 loose `*.log` files in Projects.
   - `~/Library/Caches/setnayan-shoe-work`: 1 GB.
   - The main checkout's 148 untracked files and `build-sessions/` (0.8 GB): move the living ones into the repo or `docs/history/`, delete the rest.
   - Retire `~` as a stale checkout.
   - Write a `LOCAL-FILES.md` inventory so the drive keeps the same filing rules.
15. **Clean folder layout** (owner, 6 Dec: "consolidate our website to a clean folder and arrange them properly"). This comes AFTER the consolidation verdicts, so nothing about to be merged or deleted gets tidied.
   - Root: only README · PRODUCT · AGENTS · DESIGN · SITE · STATUS · CLAUDE · CHANGELOG. The other 26 root `.md` files go to `docs/history/`.
   - `apps/web/app/` moves into route groups, which do not change URLs: `(public)` · `(auth)` · `(host)` = dashboard · `(supplier)` = vendor-dashboard and open-shop · `(guest)` = hub, find-seat, papic guest, live · `(admin)`. Plus `api/`, the sitemaps, and `dev/` (labs, never shipped). Fold the existing `(hub)` and `(shell)` groups in.
   - Shared pieces only in `components/`; feature logic in `lib/<feature>/`; tokens in `design/design-tokens.json`.
   - How: `git mv` keeps history; one area per PR; Ship regenerates screens.generated.json and the Ugat map; full CI plus a live walk before the next area. Every URL must answer the same before and after (diff the sitemap and SITE.md).

## § 12 · 8 Dec additions (controller)

- **The supplier sign-up walk** (owner OK, *"5 yes you can"*) is in progress, using a test shop on `setnayan-platform-web.vercel.app`. The owner types the password. It found two defects so far, each sent to a cloud builder:
  1. `/for-suppliers` tells a shop owner "Open your shop". Cloud session "Supplier page: shop owners see 'Go to your shop'".
  2. Step 1's free-text "Where are you based?". Cloud session "Open your shop: 'Where are you based?' finds real places", **corrected** to the owner's existing "Where are you located?" design (the `CityPin` confirm flow), on the branch `briefs/open-shop-located-2026-12-08` (`667361cb`). When its PR opens, check that it followed the correction, not the first brief.
- **Branch rules (owner, 8 Dec):** papers first, one waiting branch at a time, delete a waiting request, no limit.
  - Logged in DECISION_LOG `98710c0d`. The plan is in `build-sessions/BRANCH-RULES-PLAN-2026-12-08.md`.
  - ✅ Owner answered "Yes, both" (DECISION_LOG `3d7a9e9b`): Pro and Ultra only; each branch brings its own Business Permit and BIR 2303. 0 branches exist in prod.
  - BUILDING: cloud session "Branches: papers first, one at a time, no limit" (task_13872d5d). One PR, `do-not-auto-merge`, with the migration path and blob in the body. It needs the owner's GO pinned to the blob before merge.
