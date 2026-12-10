# HANDOFF for the new account: Setnayan, 10 Dec 2026 (written by "Setnayan controller setup", 9 Dec, finished before 02:00 PH)

> **Read this first.** It supersedes `HANDOFF-NEW-ACCOUNT-2026-12-08.md` (branch `docs/handoff-2026-12-08`), which this branch also carries, unchanged, in `build-sessions/handoff-2026-12-08/`. `MASTER-PLAN-2026-12-06.md` (in that folder) is still the order of work.
>
> ⚠ **A handoff is not evidence.** Re-measure each line with the command given before acting on it.

## 00 · UPDATE, 10 Dec 2026 ~19:00 PH. Read this before § 0 (it wins where they disagree)

**Live:** `2e994ed` (verified 17:47 PH via `/api/health`). That includes #8967 (seat plan: changes wait for Done, no Undo, Clear this table), #8970 (maker Done + ✕), #8972 (tap answers at once), #8976 (one floating thing open; corner grips; drops land), #8978 (hold to lift), #8968/#8960 (Guests add box = word bar), #8969, #8959, #8961, #8964–#8966.

**The seat plan: the owner APPROVED a new design. Build it in 3 parts; promised "live by lunchtime 11 Dec".**
- Spec: PR #8979 (`build-sessions/seat-plan-compact-prototype-2026-12-10/index.html` + README; held, docs only). Owner's link: https://claude.ai/artifact/GFzL3nU11tRmBs1wWfgjen (private to the owner's account).
- Decisions, all in Setnayan-specs `DECISION_LOG.md`, rows dated 2026-12-10, grep `SEATING HAPPENS IN THE GUESTS LIST`, `OWNER APPROVED THE SEAT PLAN PROTOTYPE`, `ROTATE-ONLY`, `KEEPS THE SETNAYAN BAR`:
  - seating happens IN the Guests list with a dark table bar (one table at a time, ‹ ›, faces, a tap seats with the +1s, it asks only when they don't fit);
  - the table picker is the overview;
  - Guests rows get a quiet "Table 5" tag;
  - "No seat yet" is a new Show filter;
  - the guest card gets a "Table 5 · Seat 3 · with …" line + Priority, and KEEPS its Table dropdown;
  - 3D is ROTATE ONLY (from a table at eye height, or from above), with no walking;
  - ONE open table at a time and at most ONE live 3D view (performance);
  - phone = full screen, top row ✕ · changes · Done · ⚙ (Guests|Seats pill dropped);
  - desktop keeps the Setnayan app bar.
- **Part 1, the seat plan shell:** builder session "Seat plan: Done, no Undo, Back, Clear this table" (`local_7c9bf534…`), branch `claude/seat-plan-one-switch` from `2e994ed1ea`. Seven commits (one per item): one switch Room·Tables·People·3D; 3D look-only and rotate (re-map the existing OrbitControls: one finger rotates, two dolly, no pan; drop WalkController); People leaves the 2D canvas; read-only columns; rail hides on People; phone full screen via `useChromeAway` + `use-shell-bar-offset.ts`; the 22 px jump fix. NOT PUSHED as of 19:00. Required proof in the PR body: real input at 375 and 390 px and on desktop; the owner's "Miguel + Table 1 did not move" repro; zero jump on the first change; old links `seat=list` / bare `gview=seats` landing right. Title prefix `DO NOT AUTO-MERGE · `; the controller releases.
- **UPDATE ~20:30: baseline regenerated on the owner's yes typed in the builder (`db43b2c8a5`; the diff removes ONLY `ThumbMenu`, checked). Hold prefix lifted, approval comment posted, scratchpad `ship8980.sh` merging at that head once green. If this account ended first: re-make it from `release-when-green.sh` and verify `/api/health` shows the merge commit. Then start parts 2 and 3 together.**
- **PART 1 IS OPEN: PR #8980 @ `ba41d4f3f2`** (7 commits, title-held, CI was running at ~19:30). Proof is in the body (fits at 375/390, zero jump, full screen 491→650 px, the Miguel repro passes, old links, 3D rotate, the desk keeps the bar).
  - **The ONE known red:** "Lint port keeps every control" fails ON PURPOSE (controls removed by ruling: Walk in/around/everyone, the List·2D·3D pill, lock Take over, the phone row's menu and count doors). It needs `pnpm port:baseline` regenerated on the PR branch, removing ONLY those entries.
  - The builder's auto-mode refused a relayed yes for this last time. The OWNER must type the approval in the builder session ("Seat plan: Done, no Undo…", `local_7c9bf534…`), or a new-account session regenerates it and the controller checks that the diff only REMOVES those entries.
  - Then the controller reviews, merges with `--match-head-commit` once every check is green (never `--admin`), and releases via `release-when-green.sh`.
  - Not verified by the builder: dark shots (the lab renders light), tablet 701–1023, a real two-finger 3D pinch.
  - Found on main, for PR 2: two "Seating X — tap a table" bars at once on People; the step line says 19 seated vs the List headline 22 (two readers).
- **PART 2 IS SPLIT (controller GO ~21:00):** 2a = commits 1–4 (one seated-count reader + guard; Guests tags, "No seat yet" Show option, amber line off; the dark table bar replacing the tools row, deleting the double "Seating X" bar; the guest card Seat line + Priority, dropdown kept), target live by lunch 11 Dec. 2b = 5–7 (the table picker with one open table, 2D, the Find your seat card, 3D from the table via a new still camera + `useLookGesture`; desktop list-left/tables-right; proof). `GuestRowLine` is extracted into one shared row. Card edits inside seating wait for Done. Same builder (`local_7c9bf534…`) branches 2a from origin/main once #8980 is live.
- **CONTROLLER RULINGS for the gaps (no Fable drawing needed):** (1) no tables yet → the table bar reads "Add tables first" and opens the Tables step; (2) tablet (701–1023) → the desktop layout until it no longer fits, then the phone layout; (3) Part 3 → a room part dragged or resized into a wall stops at the wall, and one moved into another part stops at that part's edge (never overlaps).
- **OWNER, ~21:30: "we wont start part 2a" on the old account.** The builder's self-start watch was told to stop. The NEW account starts 2a (plan: `pr2a-plan.md` in the builder's notes folder), plus the four ready fixes #8977, #8971, #8974, then #8973 last.
- **FIRST JOB ON THE NEW ACCOUNT (owner ask, 10 Dec): audit the sidebar for unfinished builds.** For every session in `list_sessions`, read its PR's state. Any open PR missing from the queue above, or any session with work that was never pushed, gets listed to the owner. Known from his screenshot: "Speed: guest Event Hub under 0.7 s" (no open PR found by title search; check that session's branch), the cloud CI-fix sessions for #8863, #8866, #8876/#8871, and "Simplification Phase 3/4". #8971 (door pass, 4 files) is the smallest ready fix.
- **SESSION AUDIT DONE ~22:00 (local Mac sessions only):** archived the 3 whose PRs merged (#8970, #8975, #8972). Every other local session still has an OPEN PR; for each, decide ship / close / still-needed:
  - Builds on the queue: #8980 (part 1), #8951/#8957 booking fee chain, #8863 first login, #8905 simplification, #8815 articles, #8941 auth, #8868 app 1.1, #8913 CI stranded checks.
  - Drawing/docs PRs (held, docs only): #8979 seat compact, #8963 Guests add box, #8962 maker Done+Back (its build #8970 merged, so likely CLOSE), #8958 seat plan Done (built in #8967), #8939 booking fee, #8920 tap menu, #8879 auth, #8925 Event Hub walk. Check each drawing's build landed, then close it with a pointer.
  - **CLOUD sessions are NOT in list_sessions** (owner's sidebar shows ~15: speed under 0.7 s, Simplification Phase 3/4, Fix CI #8863/#8866/#8876+#8871, picked tabs white #8973, icon buttons 44 px #8974, scanner camera, claim stubs, App Store wording, Phase 8 supplier 1, My Home walk, Supplier Ultra 750 GB, booth supplier list). Check each one's PR on GitHub by title.
- **CLOUD SESSIONS CHECKED ON GITHUB (~22:15): DONE, MERGED, archive them:** speed under 0.7 s (#8914), Simplification Phase 3 (#8886/#8887/#8893), Phase 4 guards (#8880/#8882), scanner camera (#8869/#8936), claim stubs build (#8874/#8937), App Store wording (#8871), Ultra 750 GB (#8923), booth supplier list (#8921).
  - **STILL OPEN from cloud:** #8885 claim-stub tear drawing (plan only), #8892 Phase 8 layouts drawing, #8905 Phase 8 Supplier 1, #8973 picked tabs white, #8974 icon buttons 44 px.
  - **All 45 open PRs** are listed in `OPEN-PRS-2026-12-10.txt` beside this file. Go through them in queue order; close drawings whose build has merged.
- **#8980 at ~22:15: 27 checks passed, 4 pending, 0 failed.** `ship8980.sh` was waiting to merge it. FIRST: if it is not merged, merge it with `--match-head-commit db43b2c8a5` once green and release.
- **SESSION ASSESSMENT (~22:30), what each open drawing/doc PR needs:**
  - CLOSE, build merged: #8962 maker Done+✕ (built #8970), #8958 seat plan Done (built #8967), #8963 Guests add box (built #8968). Archive their sessions.
  - KEEP, build still open: #8979 seat compact (parts 2a/2b), #8939 booking fee (chain #8951→#8955→#8956→#8957 open), #8879 auth (#8896 MERGED; #8941 two-step→M1 open).
  - DECIDE: #8920 seat plan tap menu drawing (only the booth part shipped, #8921; the rest unbuilt?), #8885 claim stubs that tear (no build found), #8892 Phase 8 layouts (feeds #8905), #8925 Event Hub walk report (read its findings, then close), #8913 CI stranded checks fix (review + ship).
- **#8971 door pass: APPROVED ~22:30**, hold lifted, `ship8971.sh` merging at `dc6e4de282` when green. Confirm it merged.
- **CONTROLLER DECISIONS ON THE FIVE (~22:45, owner asked for them now):**
  1. **UPDATE ~23:00: most #8925 faults are ALREADY FIXED on main** — B3 offline seal (`ca61d99be6`, `4f6d976da7`), B1 midnight (`78dc1e8ef3`), W1 check-in counts (#8926), L1 dress-code anchor (test `empty-scenes-stay-out-of-a-guests-way.test.ts`), M announce/broadcast. **Left to verify: B2 scanner manual entry, and S1 speed.** Re-walk the guest pass on prod before 12 Dec, then close #8925.
  1b. **#8925 Event Hub walk → FIRST PRIORITY, before part 2b.** The owner's real events are **12 and 18 Dec**. Fix the guest-blocking faults first: **B3** the offline ticket never saves (the seal is missing from the server HTML; `hub-saved-mark.tsx` bails to client rendering, so `sw.js` returns unsealed); **B2** the supplier scanner has no manual entry; **W1** the check-in desk says "1 / 1 attending" after a no-reply guest arrives; **L1** "What to wear" points at a missing `#site-dress-code`. Check **B1** (the Live console shuts at PH midnight) is really fixed by #8869 (merged). S1 speed and M1–M6 come after. Then close #8925 with pointers.
  2. **#8913 stuck-checks fix → review and SHIP next.** It hit us again tonight: #8971 stranded "9 of 13 required" after a title edit; fixed by update-branch.
  3. **#8920 tap menu → folds into PART 3** (room parts): the small menu on a tapped room piece ships with "room parts stay inside the room". Its "Pick a vendor" half already shipped (#8921). Close #8920 when part 3 merges.
  4. **#8892 Phase 8 layouts → approved as the design for Phase 8** (hosts, events, suppliers). Build after the seat plan; it feeds #8905. Keep it held as docs.
  5. **#8885 claim stubs that tear → OWNER SAID YES (10 Dec ~22:50, verbatim "Yes, build them").** Build it AFTER the 12 Dec event fixes, from the drawing + PLAN.md in `build-sessions/claim-stub-tickets-2026-12-08/` (supplier's logo on the stub, tear animation when used, several stubs shown together). Log a DECISION_LOG row in Setnayan-specs.
- **#8971 re-armed:** update-branch → head `b84bc8a0eb`; `ship8971.sh` merges it when green.
- **OPEN-PR ANALYSIS (~23:10; `OPEN-PRS-ANALYSIS-2026-12-10.txt`, git cherry vs origin/main):** no open PR is already fully on main. By purpose:
  - **CLOSE, purpose done:** #8958, #8962, #8963 (drawings, builds merged #8967/#8970/#8968); #8925 walk (faults fixed; verify B2 + S1 first).
  - **CHECK, then likely close:** design audits #8798–#8806, #8803, #8804 and walk #8891 (old reports; confirm their findings were consumed by the consolidation work); #8867 consolidation plan (decisions answered 8 Dec); #8933 automatic schema snapshot (merge or close).
  - **KEEP, never merge (parked/plans):** #8289 Supnayan, #8813 site map, #8809 checker, #8879 auth plan (until #8941), #8902 My Home walk (until #8977), #8894 day template drawing, #8892 Phase 8, #8885 claim stubs (APPROVED to build), #8920 (part 3), #8939 (booking fee), #8979 (parts 2a/2b), #8868 app 1.1 plan.
  - **REAL BUILDS to review + ship:** #8971 (shipping), #8913, #8973, #8974, #8977, #8951→#8955→#8956→#8957, #8941, #8843, #8905, #8815, #8863, #8866, #8765, #8808 (held for Meta).
- **SUPPLIER SHOP PAGE (owner asked ~23:15, "at its best as a template? and how we navigate in and out"):** controller verdict NO, not yet. Seen on `/testnayanw1lights?service=…&event=…` (a couple viewing from their event).
  - **Navigation: THREE exits** in one bar: "← Suppliers" (back to the event's supplier list), the SETNAYAN logo (links OUT to setnayan.com, leaving the event), and "Return to Dashboard". Fix: ONE way out, "← Suppliers", back to where they came from; the logo stops being a link inside an event (or goes to the same place); drop "Return to Dashboard". Opened from the public marketplace with no event, "←" returns to the search they came from.
  - **Words to cut** (owner rule: no unneeded text): "What their own website can't do" pitch block; "Setnayan Verified" appears twice; "New to Setnayan — many excellent suppliers are." reads oddly; check that "Only you see this note: your email and phone are not shown…" shows ONLY to the shop's owner, never to a couple.
  - Drawing first (Fable), as a template audit: full / empty / failed, phone + desktop, light + dark, entering from the event, from the marketplace and from a shared link. Then Opus builds. Not urgent before 12 Dec.
- **WHEN #8980 IS LIVE** (`ship8980.sh`; check `/api/health`), tell the builder `local_7c9bf534…` "#8980 is live, branch 2a". Its plan is saved as `pr2a-plan.md` in its notes folder.
- **PART 3 SHARES `seating-editor.tsx`,** so it goes AFTER 2a (two writers never on one file). Order: 1 → 2a → 2b and 3 (in parallel only if 3's files don't overlap 2b's).
- **Part 2, seating in the Guests list (the #8979 design):** reuse `useLookGesture` (`app/_components/plan3d/use-look-gesture.ts`) for the table's look-around, and `useOneOpenTakeover` (`lib/one-open.ts`). Add a test: two open tables, or two 3D canvases, fail. No migration (builder confirmed).
- **Part 3, room parts stay inside the room and never overlap.**
- Parts 2 and 3 start TOGETHER (two builders) only after part 1 merges; they share files with part 1.
- **The owner's plan has "1 change from 2:53 PM, not saved yet"** in his browser. It's his; never touch or test on his real plan.

**Queue after the seat plan (controller order):**
- quick fixes #8973 (tabs white), #8974 (44 px icon buttons), #8977 (My Home failed read), #8971 (door pass prints the party), #8863 (guided first login);
- then the booking fee chain #8951→#8955→#8956→#8957 (migration: owner GO pinned to the blob);
- then Branches #8866 (read-only prod check, then the GO);
- then #8941 Face ID, #8815 Articles (conflicting), #8843/#8905 supplier, #8765 supplier offline;
- app 1.1 per #8868.

**Owner said today:** replies short and mobile-friendly; he decides functions, the controller decides looks; he wants a morning note saying what's live, what's waiting and why.

## 0 · The first 15 minutes

0. ✅ Countdown video verified live at 02:04 (`685df1c`); still re-check `/api/health`. **Was:** Is the countdown video live? `curl -s https://www.setnayan.com/api/health` — expect `685df1c` or later. If not, see § 2 and release it (main must be green).
1. Rename the session **"Setnayan controller setup"**. Peers address the controller by that name.
2. Re-measure:

   ```bash
   curl -s https://www.setnayan.com/api/health
   ```
   ```bash
   gh pr list --state open --limit 60
   ```
   ```bash
   git log origin/main --oneline -25
   ```
   ```bash
   gh run list --workflow deploy-prod.yml -L 5
   ```
3. Copy the two helper scripts in `build-sessions/handoff-2026-12-10/scripts/` into your scratchpad (§ 7). The scratchpad is wiped whenever the app restarts.
4. Read § 4 (waiting on the owner) and § 5 (his decisions). Ask him nothing § 5 already answers.

## 1 · Shipped tonight (9 Dec)

Live before the evening (verified then): release `d2bbb23` (seat plan, the freeze fix, Pay-in-sheet, supplier tools, checklist jumps, Papic names), then **two-step sign-in, live as `ffa4693` at about 20:50**:
- #8896 (screens) + #8900 (migration `20271382929087_mfa_strong_session_guards_supplier_money.sql`, owner scope B = payment settings only; GO comment on #8900 pinned to blob `6e70b34b`).
- Vercel production env `TWO_STEP_SIGN_IN_ENABLED=true` added by the controller.
- Verified: prod `pg_policies` shows the 3 RESTRICTIVE policies on `vendor_payment_methods`; ledger has `20271382929087`; `/login` 200; no runtime errors.
- **Not verified:** a real sign-in with two-step. The controller may not type passwords on the live site; the owner said "I'll test it". Ask him how it went.

Merged in the evening, released together as main `ee20205388` (see § 2 for whether it went live):

| PR | What | Notes |
|---|---|---|
| #8950 | Apple sign-in in the iPhone app lands signed in | The server writes the Apple session as cookies, the way Google's already is. **Not tried in the iOS app.** Should be live before the build 12 Archive. |
| #8949 | The booking fee gates every supplier write on the pages | The SQL half is #8951, held (§ 3). |
| #8952 | A page arrives in one piece; no layer moves before its page lands | `lib/page-arrival.ts` (`holdArrival`, `afterPageArrives`). Owner approved the one-line edit removing `"HTMLElement"` from the budget route in `apps/web/scripts/port-control-baseline.json` ("yes, edit the baseline"); the controller made it, commit `6716861b39`. |
| #8953 | Dead taps: a press during a page slide reaches its button | Cause: View Transitions sent every press to `<html>` for up to ~1.5 s. Fix `lib/press-cuts-through-a-slide.ts`, mounted in the root layout. Also 3 iOS hover-first taps and the sheet handle. **Not tried on an iPhone.** Notes: `dead-taps-2026-12-09.md` in the shared notes. Measured, not fixed: Event Hub hydration gap 1.0–1.7 s at 4× CPU. |
| #8954 | Seat plan: one small menu on what you tap (drawing #8920) | Follow-ups in its PR body: chair tap in People, keyboard keys, "1 of 2" for stacked pieces, a pick hard to drop beside a door on a phone. Serpentine count fix held by a test only. |
| #8906 | llms.txt stops saying "face tagging is free"; the face-claim guard widened | Was all-green but BLOCKED (stranded suite); fixed with `gh pr update-branch`. Merged 23:13, after release `ee20205`. |
| #8795 | A fraud ban-and-wipe refreshes the raw review stats at once | Migration `20271378739449_a_fraud_wipe_refreshes_the_review_stats.sql`, controller GO pinned to blob `85024ff5` (prod check: same four views, same order, new function service_role only). Merged 23:18, after release `ee20205`. |

| #8910 | Marketing wording: /features, /papic, add-ons, studio card stop overclaiming face sorting | No shared files with #8906. Merged 23:36. Had a stale auto-merge armed from 8 Dec (see § 7). |
| #8841 | Countdown video renderer (`lib/reel-render.ts` backward compatible; dev lab `/dev/countdown-video-lab` 404s in prod) | Merged 23:39. |
| #8846 | Countdown video: the couple's page (Event Ultra gate), make, keep until the day ends, download, send to booked suppliers | Carries #8845 (closed as superseded). Independent review → 5 fixes (`72916815`, `e9d7efee`). Migrations `20271381126554_event_countdown_videos.sql` (blob `7ad5d847`) + `20271381387520_countdown_video_expiring_notice_type.sql` (blob `d11fdbac`), controller GO pinned on the PR. Merged 01:09 10 Dec as main `685df1c7`. Known limits → § 3. |

## 2 · Live state at the switch

Releases on 9–10 Dec, each verified with `/api/health`, Vercel runtime errors (none) and the migration ledger:
- `ee20205` — 23:14 9 Dec (#8950 #8949 #8952 #8953 #8954).
- `3a1543a` — 00:36–00:55 10 Dec (#8906 #8795 #8910 #8841). Ledger has `20271378739449`; `refresh_vendor_review_stats_now()` exists.
- `685df1c` (countdown video #8846) — merged 01:09 10 Dec; at 01:30 main's checks were still QUEUED behind the builders' CI runs (14 queued), so its release had NOT gone out at the switch. The controller left `release-when-green.sh` running on the Mac; it dispatches `deploy-prod` only if main has not moved. **FIRST THING:** compare `/api/health` version with `685df1c`. If it is `685df1c`, verify the ledger has `20271381126554` + `20271381387520`, `to_regclass('public.event_countdown_videos')` is not null, and Vercel runtime errors are empty. If it is still `3a1543a`, run `gh workflow run deploy-prod.yml --ref main` once main is green, then verify the same. **01:58 update: `deploy-prod` for `685df1c` was IN PROGRESS at the switch** (dispatched by the script). Verify it finished green and the checks above. ✅ **02:04 VERIFIED LIVE: `/api/health` = `685df1c`; ledger has `20271381126554` + `20271381387520`; `event_countdown_videos` exists with RLS on and 3 policies; enum value present; no Vercel runtime errors (30 min).** A duplicate `deploy-prod` for the same sha was queued at 02:04 (harmless no-op). Not tried in a browser by an Ultra couple yet. <!-- FINAL --> 

**Re-measure before trusting this:** `curl -s https://www.setnayan.com/api/health` (version) vs `git log origin/main -1`; ledger: `select version from supabase_migrations.schema_migrations where version in ('20271381126554','20271381387520')`.


## 3 · Held on purpose, with the reason

| PR | Why held | Next step |
|---|---|---|
| #8951 fee gate in SQL (migration `20271383915451_the_booking_fee_gates_every_supplier_write_in_sql.sql`) | Restrictive policies on many supplier tables at once; a mistake locks paying suppliers out. Its only red check is the exposure-surface freeze on the new `caller_shop_fee_open` grant (it must be callable by `authenticated`, like every RLS helper). | Daytime: read the migration, list every table it touches, confirm in prod (read-only SQL) that every live supplier with a paid or free fee passes `caller_shop_fee_open`, then accept the exposure entry, pin the GO, merge, release, verify. |
| #8765 supplier offline C/3 (the phone) | **`NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED` is already `"true"` in Vercel production** (read 9 Dec 22:45 via `vercel env pull`, file deleted). Merging turns offline live at once. It also retires `sw-offline.js` and moves the queue into the main `sw.js` for EVERY user. Parts A (#8284) and B (#8764) are merged and live. | Daytime, with a live walk: decide with the owner whether to set the switch to `false` first; check the service worker swap on an iPhone and Android before and after. |
| **#8955** booking fee due 7 days after the couple's first payment; an overdue fee stops the next yes. Migration `20271384044129_the_fee_is_due_a_week_after_the_first_payment.sql` (blob `9a8e2a05` at head `c74d5463`): `booking_fee_due_at()`, an `expires_at` stamping trigger + back-fill, `booking_fee_shop_overdue()` (service_role), and trigger `event_vendors_refuse_yes_while_fee_overdue` (P0001 on the `lock_agreed_at` NULL→set flip). | Money path; a wrong overdue read blocks every yes for that shop. Built 9 Dec night from the owner's rulings (DECISION_LOG cb0e43d2, d6c0c64f). | Read-only prod check: run `booking_fee_shop_overdue` logic for every live shop after the back-fill would run — none may read overdue by mistake (production has no paid fee yet). Then GO pinned to the blob, merge, release, verify a yes still works. |
| **#8956** the yes lands on the fee's pay page, with "Pay later" | Red only on guards "root map is current": `lib/ugat/screens.generated.json` is stale (on `/dev/booking-ask-lab`, nodes + `TYPE-ORDERS`, tables + `orders`). | Run `pnpm -C apps/web ugat:screens`, commit, then merge after #8955. No migration. |
| **#8957** the minimum fee becomes an admin setting (₱50 today) | Migration `20271384437958_the_fee_minimum_is_an_admin_setting.sql` (blob `eb6e822b` at head `e1bd696f`) adds `platform_settings.booking_fee_min_php NOT NULL DEFAULT 50`. **The reader selects the new column: the migration must apply before or with the code** (deploy-prod runs `db push` first, so a normal release is fine). | Review, GO, merge, release. |
| Booking fee pieces not built | "The couple hears the yes at once" (guarded by `the-couple-sees-booked-when-settled.test.ts`; own PR); greying Agree before the press while overdue (needs a drawing); a payment on a non-anchor package row starting the clock; Q6 carry-over, Q7 verified shop's own booking free, Q8/Q9 bookings lift the card. | Builder's notes: `build-sessions/booking-fee-9-dec-build/booking-fee-9-dec-build-handover.md` on branch `docs/booking-fee-9-dec-handover` @ `4e60ec31`. |
| Countdown video follow-ups (#8846 shipped 10 Dec if the release went out; check `/api/health`) | Known limits the builder named: two uploads landing together at photo 59 can both get the 1-credit price (closing it needs the record RPC = a migration); the stray sweep lists `events/` up to 5,000 keys lexicographically, so past that later folders wait; a row whose file is already gone from R2 is not cleared (doors still refuse after the day). | Small follow-up PR; none blocks use. |
| Seat plan: **"Clear this table"** (owner asked 10 Dec; the only real gap) | Checked on main 10 Dec: clear ALL seats exists ("Clear all seats", `runClearAll`, lasting Undo); seat a group exists (`assignGroup`, "Seat group here"; seat-list "Seat all N here"); fill the rest exists ("Auto arrange", "Fill the rest", "Seat everyone for me"); search exists in seat-list ("Search anyone, seated or not", Group/Role filter, drag or Move). MISSING: unseat everyone at ONE table — today it is one guest at a time (`unseat` → `unassignGuest`). **OWNER RULING 10 Dec ~00:45 (chosen from three options, after first saying the opposite): "Done, no Undo" — seat plan changes wait until the couple taps Done, and Undo is removed.** Today every change saves at once (server actions) with a 6-s one-step Undo (`undo-store.ts`) and lasting bulk Undo (`undoAutoRun`), so this changes how the whole seat plan saves. | **Plan first (Fable drawing, then Opus build):** where Done sits; what leaving without Done does (keep or discard the unsaved changes); whether Auto arrange / Clear all keep their preview-then-accept or join the Done; what a second device sees mid-edit. Then add "Clear this table" inside the same Done model. Reuse `autoArrange` intent=clear scoped to one table. Owner reads and approves the drawing before the build. **Drawing done: PR #8958 @ d08a78c1 (draft, plan only).** Controller picks (owner may override): Done stays top right; the chip counts net seat changes + dashed ring on changed tables. Owner calls, with the drawing's recommendation: leaving asks Save · Discard · Keep editing, closing the app keeps a device draft; Auto arrange / Fill the rest / Clear all join Done (their lasting Undo goes); co-hosts see the last save + "X is editing"; "Discard changes" replaces Undo; Clear this table in the table tap menu More + foot of its People sheet, locked seats stay, no confirm. Open: can an accepted auto-arrange plan be replayed at Done (PLAN § 3 step 6). #8920 (tap-menu drawing) is still open though built — close it as done. |
| Search-or-add icon shows BOTH at rest (owner 10 Dec ~01:00: *"It should not just show search icon, but a combination of search and add. This was already planned before and there is an icon already for that"*) | Exists: `components/search-add.tsx` `SearchAddIcon` (one svg: `.mg-ring`/`.mg-bar1`/`.mg-bar2`, drawing `Setnayan-specs/prototypes/motion_search_to_add_morph_2026-11-19.html`), used by `components/thumb-row.tsx` (Guests list, couple's Suppliers) and `app/_components/search-box.tsx` (supplier's Clients). Today at rest it shows 🔍 ONLY and becomes ＋ only when nothing matches or on tap/drag — so the add is invisible until you type. NOT on it: seat plan "Search anyone, seated or not" (`seat-list.tsx`), "Search people…" (`seating-editor.tsx`), add-from-people "Search a name…". | Change only the at-rest (`mode='search'` with an `onAdd`) glyph to a combined magnifier-with-plus from the same three strokes; keep ＋-alone when nothing matches and plain 🔍 for boxes with no `onAdd` (owner 19 Nov: "not all search bar converts to add"). Update guard `lib/a-search-that-adds-shows-add.test.ts`. Ask the owner if he also meant the seat plan's guest search. |
| **#8815 Articles — 02:30 10 Dec update** | Head `999f34b1`: findings 2, 4, 5, 6, 7, 9 FIXED by builder `articles-fixes` (tests fail on the old migrations); (8) untouched (owner ruling; bell-cap question in the PR body). Blobs at `999f34b1`: `20271379713767`→`9cc89a38` · `20271380934589`→`34c7dff0` · `20271381628477`→`aa680d8f` · `20271382187779`→`c7fb97af` · `20271382571649`→`3fb55c34` · `20271382968264`→`1512d1f3` · `20271383194147`→`a363a17a` · `20271384112618`→`d6cdacd1`. | Fresh independent review of the fixes, then prod read-only check of every ALTERed live table, then GO pinned to all 8 blobs. Not shipped overnight on purpose (8 migrations, live tables). |
| **#8815 Articles (Stages 1–5 + comment rule)** — #8816 CLOSED 10 Dec as superseded | Head `473aa25b` (main merged; fixes for the Writer-tag unmasking and client-set `created_at` committed). 8 migrations, several ALTER live tables (`creator_chapters`, `creator_chapter_replies`, `users`, `event_checklist_items`, `platform_settings`, `user_reports`). `20271384112618` blob now `9b0f2308…`. **Open privacy/abuse findings — fix BEFORE any migration GO:** (2) post limit skipped on draft→published; (4) proof marks + event line on anonymous rows can unmask the writer to the supplier; (5) polls bypass the hold/report/bell; (6) a failed short-version check re-calls the model on every view (cost abuse); (7) shop names match as plain substrings; (8) no reply cap (owner ruling — tell owner the spam risk); (9) `article_names_a_supplier` lets any signed-in account probe hidden shops. Owner's comment-rule rows (specs PRs #74, #76) still OPEN — land them in DECISION_LOG. | Builder fixes 2, 4–7, 9; then a fresh review; then prod check + GO pinned to all 8 blobs. Notes: branch `docs/handoff-2026-12-10-articles` › `build-sessions/handoff-2026-12-10/articles.md`. |
| **Simplification: #8843 then #8905** (owner 10 Dec ~02:10: #8843 may ship on the controller's review **and screenshots**, no owner walk) | #8843 @ `c0408a11`: main merged (550 commits), 3 semantic breaks fixed (lazy supplier doors via `supplier-panel-listen.ts`; double sheet names in `panel-name.tsx`; the-rise-screen test 7); marked ready-for-review at ~02:50 so CI runs. **NOT merged: no screenshots or walk after the merge** (preview needs the owner's approval/login; no local DB). Risks: tab scroll jump on close, a press in the first moment opens the full page, 6 pages never opened, slow first open. #8905 @ `000adef0` (draft) depends on #8843 (merged its branch in); red only on 2 Ship baseline lines: `no-door.baseline.txt` + `/dev/phase8-supplier-1-lab`, and `port-control-baseline.json` /open-shop drops `<FormPageSkeleton>` (now its Ghost). The builder's `port:baseline` run was REFUSED by the permission classifier; the controller did not run it for the builder — owner/new account decides. Lab with no sign-in: `/dev/phase8-supplier-1-lab?v=panel&p=qr`. Notes: shared notes `pr-8843-8905-merge-main-2026-12-10.md`. | Get screenshots (owner opens the preview, or a lab route) and a short walk of the five supplier tabs → merge #8843 → release → verify → then #8905 with its two baseline lines (owner OK) → release. |
| **#8863** guided first login (Step N of 9), 64 files, no migration | Conflict resolved and CI nearly green on 9 Dec night (`4c80dc5d`). Held: it changes `app/auth/callback/route.ts`, `app/login/actions.ts` and `app/dashboard/layout.tsx` for every user with **no switch**, and 9 Dec already shipped two-step and the Apple sign-in fix on that path. Owner questions in the PR body ("Not done / owner questions": per-event Discover switch needs a migration; non-wedding Home rows; cross-device resume). | **10 Dec 01:00 update:** main merged clean, head `89ee5117`. Walk NOT done: the preview and local .env both point at PROD Supabase, so a new test account is a prod write (owner must OK one throw-away account, e.g. testnayan6); existing-account and two-step walks need the owner's own test logins. Code read + prod SELECT: accounts with an event, suppliers and named next-paths are unchanged; ⚠ customers with NO event (2 of 21 measured) would land in the guided run on every sign-in until they make one (`lib/first-run-path.ts`, `login/actions.ts`, `auth/callback/route.ts`) — controller view: that is the feature's intent, but confirm they can leave it. Walk notes: branch `docs/pr-8863-walk-2026-12-10` › `build-sessions/handoff-2026-12-10/pr-8863-walk.md`. Live sign-up walk with a test account (new wedding + one non-wedding type, phone width) on a preview, then merge and release, then re-check Apple and Google sign-in on the live site. Builder's merge notes: `build-sessions/handoff-2026-12-09/pr-8863-guided-first-login-merge.md` on branch `docs/handoff-8863-2026-12-09` @ `065a4403` (login/actions.ts keeps main's two-step `secondStep` AND the PR's `destination: resumed`; `screens.generated.json` merged by hand, `ugat:screens:check` passes). |
| #8941 Face ID / fingerprint sign-in (draft, stacked) | App 1.1, on the 11th. | With the App Store steps. |
| #8939 booking fee plan (drawing only) | Owner's nine decisions, asked 9 Dec ~22:30 (§ 4). | When he answers, a builder for each approved piece. |
| #8815 / #8816 Articles | 7 migrations, 100 files; each needs a GO pinned to its blob. #8816 is red. The Articles desk builder starts only after #8815 merges (memory `articles-desk-build-queued-after-8815`). | Review and GO, one migration at a time. |
| #8905, #8843 supplier Phase 8 (drafts) | Red (guards, typecheck); #8843 is held by design. | Per `MASTER-PLAN-2026-12-06.md` Phase 8. |
| #8808 21 supplier Facebook posts | Held until the Meta app is Live. | No action until Meta. |
| #8913 CI: required checks as commit statuses | Red, 10 failures. | Low priority. |
| #8289 Supnayan iPhone shell | Parked until Setnayan is approved by Apple. | No action. |

Plans, audits and walk reports (#8925, #8920, #8902, #8894, #8892, #8891, #8885, #8879, #8868, #8867, #8866, #8813, #8809, #8798–#8806, #8804, #8803) are read-only and are never merged.

## 4 · Waiting on the owner

1. **Booking fee plan, nine decisions** (PR #8939, `build-sessions/booking-fee-simpler-2026-12-09/PLAN.md` § 5). No price change is recommended. Recommendations: keep the rate · keep the minimum but make it an admin setting · the supplier pays · **created at the yes, due when the couple's first payment is confirmed** · Maya first, the yes lands on the pay page with "Pay later" · a paid fee on a booking that falls through carries to the shop's next fee (no refund) · a booking a verified shop brings is always free · registered bookings lift the card in Find, bookings first then trust · only recent and coming bookings count, over a window he sets. **If his answer is not in this conversation, ask him once.**
2. **Two-step:** his own test result.
3. **Facebook cover photos:** made in the old cloud "ads + facebook" session; nothing was pushed to GitHub except the Wave 1 videos (specs branch `ads/video-2026-12`). He was asked to tell that session to push them to Setnayan-specs. Older covers on this Mac: `~/Desktop/Setnayan/Marketing & Content/setnayan-cover-*`, `~/Downloads/setnayan_page_cover_1640x720.png`.
4. **Offered, not answered:** Reels from the 9:16 ad videos; a "Follow Setnayan" link on the Event Hub.
5. **App 1.1 on the 11th:** App Store Connect steps and the build 12 Archive (session `apple-build-next`, PR #8868 holds the plan). Supplier subscriptions stay in 1.1.
6. **06:00 10 Dec live walk** on the test supplier `test-supplier-day-10-dec` (session `walk-event-hub-run`, PR #8925).

## 5 · Owner decisions — do not ask again

- **#8843 may ship on the controller's review, without the owner's walk** (owner 10 Dec ~02:10, asked "ship on my review and screenshots, without your walk?": *"Yes. We want to finish what we can"*). Applies to #8843 only; Phase 8 (#8905, 100 files) still gets a full review before merge.

- **9 Dec:** "if you have recommended that suits what we are building. you do not need to ask me anymore." The controller decides and reports, migration GOs included (pinned to the blob after a prod check). Still ask for real money, App Store submission, publishing, locked decisions and prices.
- **8 Dec:** the controller controls what goes live: merges green reviewed PRs and runs `deploy-prod` itself. Fixes before features.
- **9 Dec:** two-step scope **B, payment settings only** (supersedes A). Shipped.
- **9 Dec:** product names carry no number: Supplier / Event Plus · Pro · Ultra; Papic **Small · Medium · Large**.
- **8–9 Dec:** Supplier Pro 250 GB, Ultra 750 GB, prices unchanged (R2 price rise). Live (#8923).
- **9 Dec:** supplier subscriptions stay in app 1.1.
- **9 Dec:** Papic originals send on mobile data, right away (#8922 reworked).
- **9 Dec:** dress code twirl CANCELLED: "let us not do this dress code change". Do not build or re-propose.
- **9 Dec:** Meta Verified for our own Facebook page: "not now".
- **8 Dec:** simplification: hosts, events and suppliers first; public and admin later.
- **8 Dec:** supplier scanner camera drawing: "Approve, no extras". Articles desk: "Approve all picks".
- Earlier decisions: `HANDOFF-NEW-ACCOUNT-2026-12-08.md` § 6 and `DECISION_LOG.md` in Setnayan-specs.

## 6 · Reference made tonight

- **"What your booking fee gives you, and the gift"**, a Claude doc for the owner: https://claude.ai/artifact/3QCEFKtaKaa53Cc6csBPCp — every benefit of a paid fee (17), of being booked here (10), the gift rules (`lib/agree-gifts.ts`, `lib/shop-gifts.ts`), outside bookings, and a team-only list of loose ends (the "Papic 150" wording in the "A gift on every booking" Facebook post; the old "booking fee + gift" line in `withGiftOnTheBill`).

## 7 · How the controller works (traps that cost time tonight)

- **Merge:** `gh pr merge <n> --merge --match-head-commit <sha>`, only when every check passes. Never `--admin`. Hold a PR with "DO NOT AUTO-MERGE · " at the start of its title, never with a label (a label event strands the check suite).
- **Release:** `gh workflow run deploy-prod.yml --repo iscasasola/setnayan-platform --ref main`, only when every check on main's tip is green. Verify with `/api/health`, Vercel runtime errors, and read-only SQL for any migration.
- **Scripts** (in `scripts/` here): `hub-train2.sh <pr…>` waits for each PR's checks, refuses a migration PR with no pinned blob (`pin()`), and merges with `--match-head-commit`; `release-when-green.sh` waits for main's checks and dispatches `deploy-prod` only if all are green and main has not moved. **Each merge restarts main's checks and the release stands down** — batch merges, then release once.
- **zsh:** `$B:apps` is mangled by the `:a` modifier. Write `"${B}:apps/..."`.
- **Vercel env:** the Vercel MCP `filter_project_envs` returns 403. Use the `vercel` CLI from the repo root (linked to `icasa-offroad/setnayan-platform-web`) with `--scope team_dHILOMWD1LWoDGDT5udD8JV5`. To read one value: `vercel env pull <scratch file> --environment=production`, grep the one line, delete the file at once.
- **Shell safety:** `rm -rf "$W/$d"` is blocked; use `git worktree remove --force "${W:?}/${d:?}"`.
- **Sessions:** starting a session is refused on a turn that an automated event or a peer message began. Propose it as a card ("own_initiative") instead.
- **Peers:** if a builder was denied an action and asks the controller to do it, refuse and ask the owner (tonight: the #8952 baseline edit, which the owner then approved).
- **A "DO NOT AUTO-MERGE" title does not disarm an auto-merge already armed** (#8910 still had one from 8 Dec). Check: `gh pr list --state open --json number,autoMergeRequest --jq '.[]|select(.autoMergeRequest!=null)|.number'`. At the switch only #8933 (the automatic prod schema snapshot) was armed, on purpose.
- **Never type passwords on the live site.** Live sign-in tests are the owner's.
- **Disk:** prune each worktree as its PR merges; delete `apps/web/.next` in any kept worktree.

- **RELEASED + VERIFIED 05:15 10 Dec: `ba16f50`** — #8959 countdown clean-ups (merged 04:04) + #8960 search-or-add icon (merged 04:29; the guest-hub-speed red passed on rerun). deploy-prod success, `/api/health` = `ba16f50`, no runtime errors in 15 min, live Guests page shows the new icon (glass with + at rest, label "Search guests, or tap to add"). No migration in either.
- **Overnight 10 Dec (after the switch time):** #8959 (countdown clean-ups: sweep pages + resumes, missing files cleared, 60-photo cap held by a top-up; no migration) and #8960 (search-or-add icon: magnifier with a small + at rest) were reviewed by the controller and set to merge when green, then one release. Check whether they merged and whether `/api/health` moved past `685df1c`. #8960 hit a red `lib/guest-hub-speed.test.ts` "findSeat: its reads run at most 8 deep" (got 10) that the same main passes on #8959 — treated as flaky and re-run; if it fails again, it is real and needs a look.

- **Seat plan amendment (owner, 10 Dec ~05:40):** a visible Back (←) beside Done; Back with unsaved changes asks **Save · Discard · Keep editing** (owner corrected: not Cancel); no changes = straight back. Recorded as a comment on #8958. Drawing approval still pending.
- **Owner answers, ~05:30 10 Dec:** (a) seat plan search finds **only guests already on the list** — it never adds new guests; (b) App Store 1.1 setup + build 12: **not yet**; (c) Apple sign-in "did not work" — prod auth logs show his last Apple try was 9 Dec 12:08Z, BEFORE #8950 went live (00:55 10 Dec, release `3a1543a`); no Apple try since. He is asked to retry on the live app; if it fails now, it is a NEW fault (read `auth_logs` for an `id_token` grant at his retry time, then the `/user` calls after the callback). (d) He asked to see the seat plan drawing (#8958) — sent; approval pending. (e) Features page "face-tagged" wording (`app/features/_sections/_WhySetnayan.tsx`, EN + Tagalog, 4 lines) is untrue too (face matching is dormant; tags come from the QR) — replacement proposed: "Memories of you" / "the photos they're tagged in". (f) Articles owner question 9 (bell cap) explained to him; recommendation = one bell per person per post per hour.

## 8 · Builders at the switch (all stopped; nothing unpushed)

| Work | Branch / PR @ head | Notes |
|---|---|---|
| Booking fee chain #8951 · #8955 · #8956 · #8957 | At 01:30 10 Dec: **#8951 @ `d155a868`** red only on THE FREEZE (`caller_shop_fee_open`), mig `20271383915451…` blob `f8f253d2`; **#8955 @ `d480000b`** mig `20271384044129…` blob **`b7f90f2d` (CHANGED — any GO on `9a8e2a05` is void)**, risk verdict: fails safe after the legacy-charge fix (`AND c.event_vendor_id IS NOT NULL` in `booking_fee_shop_overdue`); trigger has no off switch; the back-fill marks overdue at deploy any pending fee whose first payment is >7 days old — run the note's two prod SELECTs before the GO; **#8956 @ `89250228`** no migration, Ugat re-run; **#8957 @ `afe3a17d`** mig `20271384437958…` blob `eb6e822b`, expected freeze red (`platform_settings.booking_fee_min_php`). Freeze: builder recommends accepting both via `exposure:baseline` (controller/Ship decision; verify the reasoning). Merge order: #8951 → #8955 → #8956 (re-run `ugat:screens` on whichever of 8955/8956 lands second) → #8957 (migration before or with its code). NOT built: "the couple hears the yes at once" (own PR). Note: `docs/handoff-booking-fee-2026-12-10` › `booking-fee-chain.md`. | Builder `booking-fee-chain-green`. Nothing merged. Migrations need a fresh prod check + GO pinned to the blob at the final head. |
| Guided first login #8863 | `claude/guided-first-login-022134` @ `89ee5117` | Walk notes: `docs/pr-8863-walk-2026-12-10`. Walk a–d not done (prod-only database; needs the owner's test logins). |
| Articles #8815 | `claude/happy-brown-h129rn` @ `473aa25b` | Notes: `docs/handoff-2026-12-10-articles` › `articles.md` (fix list). #8816 closed. |
| Seat plan Done drawing #8958 | `claude/seat-plan-done-drawing` @ `d08a78c1` (draft) | Plan only; owner approves before a build. |
| Countdown video | merged (#8841, #8846) | Worktree pruned. |

Disk: the Mac hit 120 MB free at ~00:55 and stopped a builder; the controller removed six merged-PR worktrees (`git worktree remove`). Prune as you go.

