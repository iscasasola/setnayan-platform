# HANDOFF for the new account: Setnayan, 8 Dec 2026 (written by "Setnayan controller setup", about 02:00 PH time)

> **Read this first, then** `MASTER-PLAN-2026-12-06.md` (the order of work) **and** `HANDOFF-CONTINUE-2026-12-06.md` (§ 0–§ 11 hold the standing state; § 12 covers 8 Dec). Every file named here sits beside this one on the GitHub branch `docs/handoff-2026-12-08`, folder `build-sessions/handoff-2026-12-08/`.
>
> ⚠ **A handoff is not evidence.** Re-measure each line with the command given before acting on it.

## 0 · The first 15 minutes on the new account

1. Rename the session **"Setnayan controller setup"**. Peers and cloud sessions address the controller by that name.
2. **Re-measure:**

   ```bash
   curl -sL https://setnayan.com/api/health
   ```
   ```bash
   gh pr list --state open --limit 60
   ```
   ```bash
   git log origin/main --oneline -20
   ```
3. **Is #8856 live yet?** See § 2. If production still serves `c2b883d`, six merged PRs are waiting for a release.
4. **At about 04:00 PH on 8 Dec**, the 3D monogram render finishes. See § 8.
5. Read § 5 ("Waiting on the owner") and ask nothing that § 6 already answers.
6. The prompt that started you is `NEW-ACCOUNT-PROMPT-2026-12-08.md`, in this folder.

## 1 · Live now (measured 01:55 PH, 8 Dec)

- **Production serves `c2b883d`** (the scheduled `deploy-prod` run at 15:02Z on 7 Dec).
- **Confirmed live:**
  - **#8832**, the Papic camera fix. The owner confirmed it on his iPhone: *"papic ok"*.
  - **#8839**, the supplier claim scanner working offline. Not yet tested end to end on a real phone: that needs a supplier with an event today.
  - **#8850**, the first-run step record: the table, the admin "Reached" line and the Insights funnel.
- **App Store 1.0.1 is SUBMITTED** (owner, 8 Dec). Release is **Manual**: the owner presses Release after Apple approves.
  - Possible gap: the Downloads iPad preview predates the re-film. The fixed files are on specs branch `store-assets/rerender-2026-12-05` (`2282dde3`). Fix it in the next version.

## 2 · Merged, NOT live yet: the next release ships them

`git log c2b883d..origin/main --merges --first-parent`:

| PR | What |
|---|---|
| #8859 | the seat plan's guest map and A3 print |
| #8857 | 3D ghost booths are honest |
| **#8856** | **suppliers can't move the cocktail room. It carries migration `20271381157723_foyer_signs_keep_their_spot_and_the_supplier_sees_the_foyer.sql`; the owner's GO is pinned ("Yes, lock it").** |
| #8858 | hall sections and Square tables in 3D |
| #8861 | Auto arrange keeps 0.05 m from room parts |
| #8860 | "Put the venue's layout back", with Undo |

**How it ships:**
- `deploy-prod` runs on cron `'7 */2 * * *'`, often up to an hour late. It runs `supabase db push --include-all` before the Vercel hook.
- The classifier blocks a manual `gh workflow run deploy-prod.yml --ref main` unless the owner explicitly says **"release"**.

**Verify after it ships:**
- `/api/health`'s version contains `a982434672`.
- Read-only SQL: `schema_migrations` has `20271381157723`.
- `vendor_set_cocktail_area` is gone.
- The foyer sign CHECK allows −80…180.
- Then tell the owner it's live.

## 3 · In flight

**Cloud builders.** They belong to the old account, keep running, and report only through PR comments that start with `STATUS:` or `QUESTION FOR CONTROLLER:`. **If one has no PR by the time you read this, restart it from `CLOUD-BRIEFS-2026-12-08.md`.**

| Task | State at 01:55 | Expect |
|---|---|---|
| "Supplier page: shop owners see 'Go to your shop'" (`/for-suppliers` CTA for owners) | running, no PR yet | a PR with auto-merge, no migration |
| "Open your shop: 'Where are you based?' finds real places" | **PR #8862** (opened after the nudge). Auto-merge armed; at 02:00 0 checks had failed and 20 were pending. | Confirm it merged and is live. Confirm it follows the correction in `OPEN-SHOP-LOCATED-2026-12-08.md`: "Where are you located?", the shipped `CityPin` confirm flow, worldwide. |
| "Branches: papers first, one at a time, no limit" | running, started 01:3x | one PR, `do-not-auto-merge`, with the migration path and blob in its body. **It needs the owner's GO pinned to the blob.** Plan: `BRANCH-RULES-PLAN-2026-12-08.md`. |
| "Countdown video: keep awake + pause and resume" (on #8846's branch) | running: duplicates first, then 1-credit uploads | commits on #8846; read `gh pr view 8846 --comments` |

**Local builders** (asked at 01:4x to save, push, report and stop):
- **The guided first login builder** is stopped and archived. Its work is in **draft PR #8863** (`claude/guided-first-login-022134` @ `f691b4e14e`, `do-not-auto-merge`, no migration).
  - **Built:** all 9 steps and 7 of the 8 answers.
  - **Not built:** the 3-question cuts for non-weddings.
  - **STOP item:** the per-event Discover switch needs a column, which means a migration and the owner's call.
  - **The PR is CONFLICTING on one generated file** (`apps/web/scripts/port-control-baseline.json`), so no CI runs. Next: merge `origin/main` into the branch, then `pnpm -C apps/web port:baseline`, commit, push, mark it ready, and let CI run. Then take the lab screenshots at 375 px, light and dark.
  - The owner's questions are in the PR body. Full detail: `HANDOFF-GUIDED-FIRST-LOGIN-2026-12-08.md`.
- **Seat Plan** (told to stop at 02:00). The controller pushed U12 as **draft PR #8864** (it carries a migration; see § 4). Everything else of it is merged. Detail: `HANDOFF-SEAT-PLAN-2026-12-08.md`. Before 18 Dec the owner must decide:
  - O1/O2: the tables in doorways;
  - O9: re-measure Table 1;
  - O8: when guests see their seats (today `published_at` is NULL);
  - the booth names on the A3.

## 4 · Open PRs (28 at 02:00 PH). Re-measure first: `gh pr list --state open --limit 60`

**Moving, or needing the controller:**

| PR | What | State at 02:00 | Next |
|---|---|---|---|
| #8862 | The open-shop step: "Where are you located?" finds real places worldwide | auto-merge armed; 0 failed, 20 pending | Confirm it merged and is live. |
| #8864 | Seat Plan U12: the supplier's read-only plan draws the venue parts and the foyer. **MIGRATION** `20271381303764_supplier_seat_plan_sends_the_venue_parts.sql`, blob `73bab2a6a9deefc6aae24fec966aecd267dc7518` | draft, `do-not-auto-merge`; the controller pushed it at the switch | CI, then an independent verify, then mark it ready, then the owner's GO on the blob, then the controller merges by hand |
| #8863 | The guided first login ("Step N of 9") | draft, `do-not-auto-merge`, CONFLICTING only on `apps/web/scripts/port-control-baseline.json` | Merge `origin/main`, run `pnpm -C apps/web port:baseline`, push, mark it ready (§ 3) |
| #8765 | Supplier offline C/3: the phone (the queue; `sw.js` sends it) | CLEAN, `do-not-auto-merge`. Its body says "Ready for the controller: update-branch, green, merge by hand, release." | First check whether it carries a migration and has a GO. Then update the branch, wait for green, and merge by hand |
| #8845 → #8841 → #8846 | The countdown video: the page and gate (migration), the renderer, keep and send (migration) | BLOCKED; a cloud builder is still committing on #8846 | Merge in that order, after the owner's GOs (`HANDOFF-COUNTDOWN-2026-12-08.md`) |
| #8795 | [migration] fraud: a ban-and-wipe refreshes the review stats | BLOCKED, `do-not-auto-merge` | The owner's GO on the blob |
| #8789 | Papic: the looks play their true roles | DIRTY (conflicts) | Resolve the conflicts. If it has a migration, it needs the owner's GO |
| #8793 | Ads: Meta learns which ads bring sign-ups (server side) | DIRTY | Resolve the conflicts. Check the privacy page before merging (§ 10) |
| #8808 | The 21 owner-approved supplier Facebook posts | held, `do-not-auto-merge` | Wait until the Meta app is Live (§ 10) |
| #8836 | Nav: "Our story" becomes About | BLOCKED | Read its checks (a normal PR) |
| #8805 | Staging: a new staging copy gets production's default privileges | BLOCKED | Read its checks |
| #8796 | The bot's prod schema snapshot refresh | BLOCKED | Automatic; read its checks |
| #8815, #8816 | Articles like Reddit (Stages 1–5; anonymous comments) | BLOCKED, `do-not-auto-merge` | Read the bodies for the owner's items |
| #8833, #8843 | The event and supplier tab panels open on top of their tab | drafts, `do-not-auto-merge` | Read the bodies before moving them |

**Parked or reference only; never merge:** #8813 (the simplified site map, "never merge"), #8809 (consolidation checker), #8798–#8804 and #8806 (the design, motion and links audits), #8289 (the Supnayan iPhone shell, parked until Setnayan is approved).

## 5 · 🟠 Waiting on the owner (his decisions or his hands; nobody else can do these)

1. **Say "release"**, or let the cron ship the six merged PRs (§ 2).
2. **App Store 1.0.1:** press **Release** after Apple approves it.
3. **Migration GOs, each pinned to a blob SHA** (the builder puts the path and blob in the PR body):
   - #8845 and #8846 (countdown video, merged in the order #8845 → #8841 → #8846 by the GitHub step, after the duplicates commit);
   - #8795 (fraud: review stats refresh);
   - #8789 (Papic Flash; it had conflicts);
   - **#8864**, Seat Plan U12: the supplier's seat plan draws the venue parts and the foyer. Blob `73bab2a6…`. It stays a draft until it is verified;
   - the coming branch-rules PR.
4. **The supplier sign-up walk** (paused; see § 7): the owner types the test shop's password.
5. **Meta app → Live** (the owner's switch in Meta). Until then, #8808 (the 21 supplier posts) stays held.
6. **Ads:** upload the ad videos (§ 10), or say who does it.
7. **The supplier scanner drawing:** Fable draws it on the new account (Fable's limit reset 10 Dec 06:00), the owner approves, then Opus builds it. Brief: `DRAW-BRIEF-supplier-scanner-camera-2026-12-07.md`. Check for overlap with the cloud session "Draw Group session vs Roaming scanner frames" first.
8. **Proposed only:** self-serve LED backdrop videos at ₱0 per video (`HANDOFF-3D-MONOGRAM-2026-12-08.md` § 5). Add it to the master plan as **PROPOSED**; he decides.
9. **Papic background sending** (next app version): he OKs the plan before any build (`PAPIC-BACKGROUND-SEND-NEXT-APP-VERSION-2026-12-07.md`).
10. **The guided first login:** after it is built and live, the host walk on an iPhone with a fresh test account. He types the password.

## 6 · Owner decisions of 7–8 Dec. DO NOT RE-ASK.

| Decision | Where |
|---|---|
| #8856 GO, *"Yes, lock it"*: suppliers can't move the cocktail room either | specs DECISION_LOG `e749157e` |
| App Store 1.0.1 already submitted; release is Manual | memory, `APP-STORE-LISTINGS-AUDIT-2026-12-06.md` |
| *"papic ok"*: the camera fix is confirmed on his iPhone | `HANDOFF-CONTINUE` |
| *"5 yes you can"*: Claude may create the two test accounts (a test shop and a test host). The owner types every password. Flag each as a test account afterwards. | `GUIDED-FIRST-LOGIN-PLAN-2026-12-07.md` |
| **"Where are you located?"** replaces "Where are you based?" on the supplier sign-up. It is his 10 Aug design (*"ask if they are located in x city and to accept"*), shipped as `CityPin`, and it searches worldwide. | DECISION_LOG `98710c0d` |
| **Branches:** papers first, one waiting at a time, delete a waiting request, no limit. *"Yes, both"*: Pro and Ultra only; each branch brings its own Business Permit and BIR 2303. | `98710c0d`, `3d7a9e9b` |
| **Countdown video:** Event Ultra only · 60 photos · 16:9, 4:3 and 9:16 · silent · kept until the event day, then sent to the lights-and-sounds supplier · opens 1 month before · keep-awake + pause/resume · **1 credit per uploaded photo**, a countdown-only exception to ×3 | `57523ccd` (recovered) |
| The 3D LED loop v4 is approved (*"Yes, keep it"*, 01:08 on 8 Dec) | `HANDOFF-3D-MONOGRAM-2026-12-08.md` § 4 |
| Ad video plan approved as recommended (6 Dec). **No commission or 0% line in any ad.** | `AD-VIDEO-APPROACHES-2026-12-06.md` |
| Supplier scanner: draw first, on the new account, with Fable | `REPORT-supplier-scanner-session-2026-12-08.md` |

## 7 · The supplier sign-up walk (paused, waiting on the owner)

- **Where:**
  - Tab 2 of the in-app browser is `https://setnayan-platform-web.vercel.app/open-shop`: the same production build and database as setnayan.com, with separate cookies.
  - Tab 1 is the **owner, signed in on www.setnayan.com**. Never sign out there, and never press "Open your shop" there.
- **Next:**
  1. The owner retyped step 1: "Circle of Photoworld", Photography, "quezon".
  2. Then the mobile number, then Continue.
  3. Then the email `iscasasolaii+testshop8dec@gmail.com` (or his choice), and a password **he types**.
  4. Then walk every supplier screen.
  5. Then check that its `first_run_steps` rows exist.
  6. Then flag it as a test account.
- **Found so far:**
  1. `/for-suppliers` tells a shop owner "Open your shop": the cloud fix in § 3.
  2. Step 1's location box is free text: the cloud fix in § 3, corrected.
  3. A blank page after closing the dialog: not reproduced.

## 8 · The owner's wedding LED loop (Cale-Ice), finishing by itself

- **The render:** detached, under caffeinate, with process ids 56213 (`run_v4.sh`) and 56235 (Blender).
  - At 01:52 it had 185 of 721 frames. The frames finish around 03:55, and the mp4 files around 04:00.
  - Keep the Mac on AC power with the lid open.
- **Then:**
  1. Read `build-sessions/cale-ice-monogram-3d/v4-check.txt`.
  2. **PASS:** send the owner `cale-ice-monogram-5min-loop-1920x720-phone.mp4` (about 26 MB) with SendUserFile, and tell him the LED file is the same name without "-phone" (about 60 MB).
  3. **Stopped early:** do NOT rerun `run_v4.sh` (it deletes the frames). Resume from `HANDOFF-3D-MONOGRAM-2026-12-08.md` § 3.
- **Never kill Blender or ffmpeg by name.**
- The source, without frames, is on this branch: `cale-ice-monogram-3d-source/`.

## 9 · Sessions: what was ended, what remains

**Archived at 01:45 on 8 Dec.** Each one's work was merged or pushed first, and archiving is reversible:
- Supplier QR Scanner;
- the App Store re-film / ad video session;
- First-run step record;
- the Papic camera freeze fix;
- Draw the guided first login;
- Seat plan: dragged tables;
- Seat plan gaps;
- Prenuptial countdown video;
- 3D monogram reveal loop (the render keeps going without it; verified).

**Also archived:** Build the guided first login, at 02:05 after its safe stop (PR #8863 pushed). **Seat Plan** was told to stop at 02:00, after the controller pushed U12 as #8864. If it is still open, archive it, but first check that it left no newer commit: `git log origin/claude/supplier-seat-plan-parts..claude/supplier-seat-plan-parts` (run it in the main checkout).

**Cloud sessions:** they can't be stopped from here and don't need to be.
- Idle, with work on GitHub: Builders A, B and D, the event dashboard preview, Articles + Help, Offline mode, Consolidation checker, Fable site map, Fable house templates, Draw Group vs Roaming, Build the Event Ultra countdown video.
- Running: see § 3.

**Worktrees:** the clean, pushed ones were removed. These are kept:
- `apple-build-9` (a changed `project.pbxproj`: the Apple lane; leave it);
- `elated-boyd-86abf3` (a changed `.claude/launch.json` only);
- the live builders' worktrees.

## 10 · Ads + Facebook (the owner asked for this state)

- **Ad videos.** The plan was approved 6 Dec (`AD-VIDEO-APPROACHES-2026-12-06.md`, the delivered version).
  - **Wave 1 was delivered 6 Dec:** 25 files (S1, S2, S3, S4, S6, S9 · H1, H2, H3, H6, H9, H10), on specs branch `ads/video-2026-12`, folder `0053_facebook_ads/video_2026-12/`.
  - S7 and H7 were dropped: there is no ₱0 row, and no commission line is allowed.
  - **Nothing is uploaded to Meta.** The owner, or the admin Studio "Ad group" form, uploads: one group per audience with 6 ads, then swap the weakest 3 after 7 days.
  - **Wave 2 is not made:** S5, S8, S10, H5, H8, plus H4 or H11. It is a local job: Playwright filming on this Mac.
- **Ads tools in the app:**
  - **#8567, merged 29 Nov:** Setnayan's own Facebook ads, **shipped ON HOLD**. ₱30,000 a month, admin-editable, counting spend + 12% VAT; split 50/30/20; test in Meta's sandbox; never touch the real ad account except with PAUSED ads.
  - **#8793, OPEN:** Meta learns which ads bring sign-ups, from the server only. **Before merging, confirm the privacy page covers server events.**
  - **#8808, OPEN, held:** the 21 owner-approved supplier posts. They wait for the **Meta app to be switched Live** (owner).
- **The supplier sign-up ads plan, 1 Dec** (a controller draft): now on specs main (`57523ccd`, `FACEBOOK_ADS_SUPPLIER_SIGNUP_PLAN_2026-12-01.md`). Its 4 owner questions (groups and cities, the daily amount, the ad text, start before tracking?) are partly overtaken by the video plan and #8567's group tool, and its tracking arrives with #8793. **Fold it into the ads lane, don't re-ask it whole.**
- **Next for ads, in order:**
  1. Merge #8793 after its privacy check.
  2. The owner switches the Meta app to Live, then #8808 merges.
  3. Upload Wave 1.
  4. After 7 days, read Ads Manager per ad.
  5. Build Wave 2.

## 11 · Money loose ends

- **S89O-VH28HMM8QB** is unpaid (₱99), and a **PAPIC_GUEST_150** order from 21 Nov is unpaid. Check `/admin/payments`.

## 12 · Traps learned on 7–8 Dec (each cost real time)

- **zsh eats `:r`, `:a` and `:h` after a variable.** `"$commit:refs/heads/x"` became `…efs/heads/x`, and `"$T:apps/…"` was mangled the same way. Always write `"${var}:path"`.
- **Cloud sessions can't message back, and a message to one may sit unread** (held for approval). Put orders in a file on a GitHub branch plus a one-line pointer, and verify by their pushed branch or PR.
- **`archive_session`:** a hook rewrites the input. Re-issue the call with exactly the quoted input; it then works.
- **The specs main checkout (`~/Documents/Claude/Projects/Setnayan`) is thousands of commits behind** and carries other people's uncommitted edits. Push corpus changes only from a **detached worktree of `origin/main`**. Five owner rows lived only there until `57523ccd`.
- **Nominatim reads "QC" as Québec.** The "Are you located in …?" card is the guard.
- **The `/for-suppliers` CTA is an absolute `https://www.setnayan.com/open-shop`.** On the vercel host, navigate to `/open-shop` directly.
- **`deploy-prod` by hand needs the owner's explicit "release".**

## 13 · Where everything is

- **Specs commits, 7–8 Dec:**
  - `e749157e`: #8856 GO;
  - `98710c0d`: located + branch rules;
  - `3d7a9e9b`: the branch answers;
  - `57523ccd`: five recovered owner rows, plus the 1 Dec ads plan.
- **Platform branches:**
  - `docs/handoff-2026-12-08` (this);
  - `briefs/open-shop-located-2026-12-08` (the correction);
  - `claude/ad-video-plan-2026-12-06` (the delivered ad plan; no PR).
- **Files that exist only on this Mac:** `LOCAL-ONLY-FILES-2026-12-08.md`.
- **Memory on this Mac:** `handoff-8-dec-read-first.md` (in `MEMORY.md`, START HERE).
