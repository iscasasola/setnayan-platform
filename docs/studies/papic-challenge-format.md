# Study: every Papic Challenge names its exact format

> **Status:** study and plan only. Nothing here is built or migrated. 1 Dec 2026.
> **Ruling (owner, 1 Dec 2026, verbatim):**
> "for the papic challenges. we can also preset what they need for that challenge. example 5 second greeting video. so this should be a 5 second snippet. cannot use other settings. locked at 5." · "if it is a photo, a snippet (how many seconds) it needs to be specific. so all challenges will be created like this."
>
> **Meaning:** every challenge carries exactly one format: **Photo**, or **Snippet · N seconds**. When a guest arms a challenge, the camera locks to that format. There is no Photo ⇄ Snippet switch, and the clip stops at N seconds.
>
> **Not yet in the corpus.** `DECISION_LOG.md` has no row for this ruling. Its last row is the 1 Dec jewellery-maker row. A ready row is in §8.
>
> **Owner answers, 1 Dec 2026 (to the four questions in §6):**
> 1. Early stop: **"no"**. A challenge snippet always runs the full N seconds.
> 2. **"yes. if not defined then stay 10 seconds"**. The greeting (`pabati`) is 5 s; any clip whose prompt names no length is 10 s.
> 3. Seat camera: **"yes"**. The same lock applies.
> 4. Lengths: **"3,5,10"**. Only 3, 5 or 10 seconds.
>
> Sections 2 to 7 below already follow these answers. Where the first draft recommended something different, it has been changed.

Anchors below are greppable strings. Paths are from `apps/web/` unless they start with `supabase/`.

---

## 0 · Corrections to the brief

- **The board has 10 slots, not 20.** The 20-slot model (DECISION_LOG 2026-07-23) was replaced on 27 Oct by "ARE 10 SLOTS — CHANGE ONE TO REPLACE IT" and "FINAL SHAPE". Code: `BOARD_SIZE`, `ACTIVE_CHALLENGE_CAP` in `lib/papic-missions.ts`.
- **"Armed" already means something on the board.** `papic_missions.armed_at`, `armed_duration_minutes` and `papic_arm_challenge` are the host's **timed challenge**: how long a prompt is on air, 30, 60 or 120 minutes (DECISION_LOG 2026-09-01). The guest's "arm" (`ArmedChallenge` in `papic-challenge-panel.tsx`) is a different thing.
  - The new column must not be called a "duration": `duration_minutes` is already taken.
  - Name it **`clip_seconds`**.
- **Five-second prompts are rare.** Only one library row reads "Five seconds" (`blessing-cam`). The house pattern is "Ten seconds." (see §2.4).
- **The seat-camera branch is not on GitHub.** `claude/papic-send-stuck-44b616` and `fetchSeatChallenges` are not on `origin`. §5 studies the seat from `main` and states what the branch is said to change.

---

## 1 · What exists today

### 1.1 The format columns

| Column | Allowed values (CHECK) | Prod, 1 Dec (SELECT only) |
|---|---|---|
| `papic_challenge_library.capture_kind` | `photo · clip`, NOT NULL. Narrowed by `20271159146115_retire_pabati.sql` (`papic_challenge_library_capture_kind_check`). | 631 rows: 346 photo, 285 clip, all active |
| `papic_missions.capture_kind` | `NULL · photo · clip · pabati`. `papic_missions_capture_kind_check` in `20271117738153_papic_challenge_library_and_board.sql` was **never narrowed** when pabati retired. | 205 rows across 17 events (detail below) |

The 205 `papic_missions` rows:

- `prompt`/photo: 88
- `prompt`/clip: 77
- `video_greeting`/clip: 10
- `video_greeting`/**pabati**: 1 (source `setnayan`, active)
- `roster`/photo: 9
- `toast_or_dance`/photo: 1
- `vendor_booth`/**NULL**: 19 (source `auto`)

By source: 0 couple free-text rows (`library_id IS NULL` with a kind set: 0) and 0 supplier custom rows. Only 1 completion exists in prod, and no completion has a kind mismatch. **A backfill is safe now and only gets harder later.**

The canonical library is **TypeScript, not SQL** (corpus `Papic_Games_and_Vendor_Missions_Spec_2026-07-21.md` §10.3):

- `lib/papic-challenge-pool.ts` holds each entry's `kind`, with block defaults set by `block(…, { kind: … })`.
- `lib/papic-challenge-sql.ts` generates the seed `INSERT … ON CONFLICT … capture_kind = EXCLUDED.capture_kind`.
- `20271154904649_five_hundred_papic_challenges.sql` is that generated output.

### 1.2 What reads `capture_kind`

| Reader | Uses it for |
|---|---|
| `papic_guest_missions(p_guest_id)` (latest definition: `20271154904649_five_hundred_papic_challenges.sql`) | Returns `capture_kind` in its result table (`… source text, capture_kind text, library_id smallint, board_slot smallint`). |
| `app/api/papic/guest-missions/route.ts` → `GuestMissionRow.capture_kind` (`lib/papic-missions.ts`) | Passes it through to the camera. |
| `ChallengePill` (`app/papic/guest/_components/papic-challenge-panel.tsx`) | The **hint only**: `MISSION_TYPE_LABELS[…]` + `' · Clip'` / `' · Photo'`. **Never the camera mode.** |
| `couple-challenges-manager.tsx` | `KIND_LABEL`: `photo: 'Photo'`, `clip: 'On camera'`. |
| `_components/challenge-add-sheet.tsx` | Library rows and the slot row: `'Clip' : 'Photo'`. The library filter `PickMenu` is labelled `"Photo or clip"` (`data-papic-challenge-kind`). |
| `lib/papic-challenge-picker.ts` | Library search filter: `filters.kind === 'clip'` → `.eq('capture_kind','clip')`. |
| `lib/papic-ceremony-sequence.ts` · `lib/papic-challenge-clock.ts` | Carry `captureKind` for the run-of-show moments and the on-air clock. |
| The timed-clock reader in `20271188710305_papic_timed_challenge_duration.sql` | Returns `m.capture_kind` beside `armed_duration_minutes`. |
| Labs | `app/dev/papic-camera-lab/lab-challenges.tsx`, `app/dev/home-lab/page.lab.tsx`. |

**The live wall and Memories do not read `capture_kind`.**

- `lib/live-wall.ts` reads the prompt through `displayChallengePrompt`.
- `lib/event-memories.server.ts` selects `mission_id, prompt, source, vendor_id, board_slot, removed_at`.
- Both draw the real capture (`papic_guest_captures.media_type`).

Neither needs to change. A "5-sec" chip on Memories would be optional decoration, not truth.

**Three words for one thing.** The same format reaches people as "Clip" (pill, add sheet), "On camera" (couple list) and "Snippet" (camera switch). The corpus already ruled on this: DECISION_LOG 2026-09-22, "ONE WORD FOR A 10-SECOND CAPTURE: "SNIPPET"": *"use snippet everywhere"*, meaning everywhere a person reads it. The stored value stays `clip`. This work brings the other surfaces in line with that ruling.

### 1.3 The camera's mode switch and clip cap (`app/papic/guest/_components/papic-guest-capture.tsx`)

- `const MAX_CLIP_MS = 10000;` is the "10-SECOND CLIP CAP (owner 2026-07-22 · §0)".
- `const [mode, setMode] = useState<'photo' | 'snippet'>('photo')`.
- **The switch:** `role="group" aria-label="Photo or snippet"` with `data-tour="camera-mode"`, two buttons mapped from `(['photo','snippet'] as const)`, each `disabled={recording}`.
- **The shutter:**
  - In Photo, a tap takes a photo and a hold (`HOLD_MS`) records a clip.
  - In Snippet (`mode === 'snippet'`), a tap starts the clip; a second tap, or letting go after a hold, stops it.
  - So **a guest can make a clip from Photo mode.** The lock has to close the hold path too, not just the switch.
- **The stop and the countdown:**
  - `stopTimerRef.current = setTimeout(stopRecording, MAX_CLIP_MS)` ("HARD 10-second stop").
  - `rec.onstop` clamps the length with `Math.min(Date.now() - startedAtRef.current, MAX_CLIP_MS)`.
  - The countdown is drawn in three places: the REC bar `(recElapsed / MAX_CLIP_MS)`, the shutter ring (`strokeDashoffset … recElapsed / MAX_CLIP_MS`), and the line `` `Recording… ${Math.ceil((MAX_CLIP_MS - recElapsed) / 1000)}s left` ``.
- **Help copy** says "(up to 10s)" in the hint line and the `InfoTip`.
- **The armed indicator** is `armedChallenge && !exhausted` → "Next shot: {prompt}" (`Trophy` icon). It is display only.

### 1.4 The arm flow (`papic-challenge-panel.tsx`)

`useGuestChallenges` owns the state. `ChallengePill` is the `PickMenu` with `label="Papic Challenges"`. `ChallengeFollowUp` is the line under the shutter.

- **`arm(m, retake)`** stores `{ missionId, prompt, retake, captureIdAtArm }` and reports `ArmedChallenge` to the camera. It does **not** carry `capture_kind`.
- **`disarm()`**, the "Cancel the challenge" option, clears that state.
- **COMMENCE:** an effect fires on the next new `lastCaptureId` (`lastCaptureId !== armed.captureIdAtArm`) and POSTs `/api/papic/guest-complete-mission` with `{ missionId, captureId, consentToShare:false }`.
- **`lastCaptureId` is set in `onSavedCapture`.** That runs from the uploader's `recorded` event for `latestShotRef`, which is the latest shot in this camera's queue.
  - **A gap:** files added through "Add from your phone" (`openPhone`) join the same queue. An uploaded file can therefore become the shot that completes an armed challenge, at any length and of either kind.
- **Completion:** `completeMission` (`lib/papic-games.ts`) → **`papic_complete_mission`**. Latest definition: `20270905044875_papic_target_role_guard.sql`.
  - It checks: the guest, that the mission is active, approved and targeted, and that the capture belongs to the guest.
  - **It never checks `media_type` or `duration_ms`.** Today a photo completes a clip challenge and the reverse.
- **The capture row already holds what a check needs:** `papic_guest_captures.media_type` (`papic_guest_captures_media_type_chk`: photo | clip) and `duration_ms`.
  - The `COMMENT ON COLUMN …duration_ms` is stale: it still says "5000ms". The live cap is 10 000 ms.
  - `app/api/papic/guest-capture/route.ts`: `MAX_CLIP_MS = 10000` and `parseDuration` (`n > MAX_CLIP_MS` → `too_long`). The RPC clamps with `LEAST(ms,10000)`.

### 1.5 Every create path

| Path | Where | `capture_kind` today |
|---|---|---|
| Library seed | `lib/papic-challenge-pool.ts` → `lib/papic-challenge-sql.ts` → `20271154904649_five_hundred_papic_challenges.sql` (plus `…papic_story_challenges*.sql`, `…challenges_hang_on_the_ceremony.sql`) | Set (photo or clip) |
| Setnayan board fill | `ensure_papic_board` (latest: `20271292346034_a_removed_challenge_keeps_its_photos.sql`) copies `l.capture_kind` | Copied from the library |
| Couple picks from the library | `addLibraryChallengeAction` (`studio/papic/actions.ts`) `insert({… capture_kind: row.capture_kind …})` | Copied |
| Couple replaces a slot | `deleteCoupleChallengeAction` re-inserts `capture_kind: removed.capture_kind ?? null` | Copied or NULL |
| Run of show | `lib/papic-ceremony-sequence.ts` (moment rows) | Copied |
| **Couple writes their own** | `createCoupleChallengeAction` `insert({ mission_type:'prompt', source:'couple', prompt … })` | **Always NULL** |
| **Supplier writes one** | `createVendorChallenge` (`lib/papic-games.ts`) → RPC `papic_create_vendor_challenge(UUID, TEXT)` (`20270902380131_papic_vendor_challenge_rpcs.sql`; grants re-stated in `20271331982978_specialized_tools_unlock_and_trial.sql`). UI: `app/vendor-dashboard/clients/[eventId]/_components/vendor-challenge-section.tsx` (`<textarea name="prompt">`) | **Always NULL** |
| **Auto booth missions** | `ensure_papic_auto_missions` (latest: `20271030569442_sec_close_anon_rpc_round_two_and_default_privileges.sql`), `mission_type='vendor_booth'`, prompt from `boothMissionPrompt`: "Get a photo at …'s booth" | **NULL**, though the prompt says "photo" |
| Admin library | **None.** No admin screen edits `papic_challenge_library`, and none is drawn (corpus agent: only a "Comp Papic Challenge" SKU row in `prototypes/admin_dashboard_2026-10-08_fable.html`). Library changes ship as code (the pool) plus a generated migration. | n/a |

---

## 2 · The schema change

### 2.1 The smallest change

Add one column to both tables. Keep `capture_kind` as the photo/clip switch, because every reader already uses it.

```sql
-- papic_challenge_library AND papic_missions
ADD COLUMN clip_seconds smallint;
CHECK ( (capture_kind = 'photo' AND clip_seconds IS NULL)
     OR (capture_kind = 'clip'  AND clip_seconds IN (3, 5, 10)) )
```

- **The allowed set is the owner's (1 Dec, answer 4: "3,5,10").** 10 is also the existing clip cap (DECISION_LOG 2026-07-22 §0, `MAX_CLIP_MS`). Name the set once in `lib/papic-missions.ts` (for example `CHALLENGE_SNIPPET_SECONDS = [3, 5, 10]`). The CHECK is its SQL twin, and a guard test keeps the two equal.
- **Library:** make the column NOT NULL for clips through the CHECK above.
- **Missions:** narrow `papic_missions_capture_kind_check` to `photo · clip`, and make `capture_kind` **NOT NULL** after the backfill. That is the ruling: "all challenges will be created like this."

**Why not one `format` text column (`photo`, `snippet_5`)?**

- It would touch every reader in §1.2.
- It would break the `filters.kind` query in the picker.
- It would need parsing in SQL.

A nullable `smallint` beside the existing kind is additive. Old readers keep working, and a reader that ignores it degrades to today's behaviour.

**No price is involved.** A snippet's credit cost already comes from its length through `papicCaptureCost` and the owner's length table (`lib/papic-cameras-pure.ts`, "1–2 → 2 · 3 → 3 · 4–6 → 5 · 7–10 → 8"). A locked N makes the cost of a challenge snippet **known before the shot**. Any cost line uses `papicCaptureCost('clip', n*1000)`, never a typed number.

### 2.2 `pabati` and NULL

- **`pabati`:** the one live mission (`video_greeting`/`pabati`, source `setnayan`) becomes `clip` with the library row's seconds. The CHECK then narrows. This is the same order `retire_pabati` used on the library: convert first, then narrow.
- **NULL on `vendor_booth` (19 rows):** backfill `photo`. The prompt already says "Get a photo". `ensure_papic_auto_missions` inserts `capture_kind = 'photo'` from now on.
- **NULL on couple and supplier writes (0 rows today):** both writers must send a format from now on (§4). The NOT NULL constraint is the backstop.

### 2.3 How the reader returns it

- **`papic_guest_missions`:** add `clip_seconds smallint` to `RETURNS TABLE`. This needs `DROP FUNCTION` + `CREATE`, because Postgres refuses a changed result type on `CREATE OR REPLACE`. Re-grant exactly as the current definition does.
- **Code:** add `clip_seconds: number | null` to `GuestMissionRow`. The timed-clock reader and `lib/papic-challenge-clock.ts` / `lib/papic-ceremony-sequence.ts` carry it the same way.
- **One formatter:** a single label function in `lib/papic-missions.ts` (for example `challengeFormatLabel(kind, seconds)`) gives "Photo" or "Snippet · 5 s". Every surface in §4 imports it. A second copy is a defect (`design-and-wiring.md` §C8).

### 2.4 Backfill: the library (631 rows) and event missions (205 rows)

Prod counts, 1 Dec. Parsed with `(one|…|ten|\d+)[ -]sec` on title plus prompt.

| Clip library rows | Count | Seconds |
|---|---|---|
| Prompt says "Ten seconds" (121 at the end, "… Ten seconds."; 149 elsewhere, "Ten seconds: …", "Ten seconds of …") | 270 | **10**, unambiguous |
| "Challenge someone to a 10-second dance battle." (`dance-off`, id 17) | 1 | **10** |
| "Five seconds to camera: your wish for them." (`blessing-cam`, id 4) | 1 | **5** |
| **No seconds in the text** | **13** | see below |
| Photo rows | 346 | NULL. The 8 photo rows containing "second" (`hair-check`, `freeze-frame`, `second-plate` …) use the ordinal and are not durations. |

**The 13 clip rows whose seconds cannot be read from the text:**

| id | slug | prompt |
|---|---|---|
| 1 | `steal-a-dance` | Sneak onto the floor and dance with the bride or groom. Now. Go. |
| 5 | `pabati` | Leave the newlyweds a video greeting. |
| 12 | `catch-the-cart` | Ice cream, coffee, fishball, cotton candy — catch a cart in action. |
| 15 | `tunnel-run` | Dance your way through the grand entrance or send-off tunnel. |
| 16 | `bust-a-move` | Your best move, on the floor, no warning. |
| 19 | `request-a-song` | Shout your request at the band or DJ. |
| 21 | `conga-line` | Start one. Do not stop. |
| 25 | `under-the-lights` | Catch the LED wall, fairy lights, or dance-floor glow. |
| 32 | `runway-moment` | Best runway walk, then pose. Show the fit. |
| 37 | `bouquet-catch` | Catch the toss (or the scramble for it). |
| 38 | `confetti-moment` | The petal, bubble, sparkler, or confetti toss. |
| 40 | `grand-finale` | The send-off or the last dance. |
| 1221 | `the-toss` | Catch the bouquet or garter toss — or the scramble. |

**The plan:**

1. **Set seconds in the source, not in SQL.** Add `seconds?: number` to pool entries in `lib/papic-challenge-pool.ts`, with a block default of `seconds: 10` for clip blocks. `lib/papic-challenge-sql.ts` emits `clip_seconds` in its `INSERT … ON CONFLICT DO UPDATE`. Regenerate the seed.
   - **Ruled (answer 2):** the 13 rows above get **10** ("if not defined then stay 10 seconds"). `pabati` (id 5) gets **5**. `blessing-cam` gets 5 from its own text. Every other clip gets 10.
   - Every backfilled value is in {3, 5, 10}, so the CHECK holds with no exceptions.
2. **Add a guard test, `every-clip-names-its-seconds`:**
   - Every clip entry resolves to a `seconds` value in `CHALLENGE_SNIPPET_SECONDS`.
   - Any prompt that names a length ("ten seconds", "10-second", "five seconds") must equal its `seconds`.
   - This keeps §10.7 of the Games spec true ("every clip that asks a guest to SPEAK names the ten seconds") and catches drift. It is modelled on the existing tests in `lib/papic-challenge-pool.test.ts`.
3. **Event missions (205 rows) in the same migration**, in this order:
   1. `UPDATE papic_missions m SET clip_seconds = l.clip_seconds FROM papic_challenge_library l WHERE m.library_id = l.library_id AND m.capture_kind IN ('clip','pabati')`.
   2. Set `capture_kind='clip'` where it was `pabati`.
   3. Set `capture_kind='photo'` where `mission_type='vendor_booth' AND capture_kind IS NULL`.
   4. Any remaining NULL becomes `photo`. That is 0 rows today, but the step makes the migration safe in replay.
   5. Then the CHECKs and NOT NULL.
4. **Write a read-only proof query in the migration's footer comment**, as `retire_pabati` does: counts per (kind, seconds), and zero rows that break the CHECK.
5. **Migration hygiene:**
   - Allocate with `pnpm migration:new`.
   - Label the PR `do-not-auto-merge`.
   - Add a reasoned line for the new column in `tests/db/ugat-concept.baseline.txt`.
   - Satisfy `ugat-both-ends`: the writers are the seed, the couple, the supplier and the booth; the reader is `papic_guest_missions`.
   - Never apply it to prod by hand.

---

## 3 · The camera while a challenge is armed

### 3.1 Behaviour (recommendation)

| Moment | Photo challenge | Snippet · N challenge |
|---|---|---|
| **On arm** | `mode` is forced to `'photo'`. **Holding does not record.** Hold detection is off while armed, so a hold falls through to a tap. | `mode` is forced to `'snippet'`. A tap starts the clip. |
| **The switch** | Stays drawn but **disabled** (`disabled`, plus `aria-disabled` with a reason). See §3.2. | Same. |
| **Recording** | n/a | The stop timer is `N*1000`, not `MAX_CLIP_MS`. The REC bar, the shutter ring and "Recording… Ns left" all count down **from N**. One `clipCapMs` value replaces `MAX_CLIP_MS` in those three places. |
| **Early stop** | n/a | **Ruled: none (answer 1, "no").** Once started, the clip runs exactly N seconds. A second tap does nothing, and letting go after a hold does nothing. The only way out is a **Cancel** on the recording, which throws the clip away and keeps the challenge armed. The guest gets exactly N seconds, and the credit cost is the one for N. |
| **Hint lines** | "Tap for the challenge photo." | "Tap to record · stops at N s." This replaces "(up to 10s)" in both the hint line and the `InfoTip`. |
| **Armed indicator** | "Next shot: {prompt}" plus the format label (`challengeFormatLabel`). | Same, for example "Snippet · 5 s". |
| **Disarm** ("Cancel the challenge", completion, or the challenge going off air or paused) | `mode` returns to **what the guest had before arming**. Keep it in a ref, and don't reset to Photo, so a guest who chose Snippet keeps it. The switch re-enables, and the cap returns to `MAX_CLIP_MS`. | Same. A disarm during recording waits for the clip to finish; it never cuts it. |

**Wiring:**

- `ArmedChallenge` gains `captureKind: 'photo' | 'clip'` and `clipSeconds: number | null`. `arm()` copies them from the `GuestMissionRow`.
- The camera derives `lockedMode` and `clipCapMs` from `armedChallenge`.
- Nothing new goes on the server path for the arm itself; the change is to existing camera state.

**Close the upload hole too.** Tag the shot with the armed mission when the shutter fires: add `missionId` to the `saveShot` call or to the shot record in `lib/papic-upload/`. COMMENCE then completes only a shot that **carries** that mission id, not "whatever landed next".

- This shuts out "Add from your phone" files.
- It shuts out a stale shot still sitting in the offline queue.

### 3.2 Hidden or disabled?

**Disabled, drawn in place.** Reasons:

- The house standard has no general hide-vs-disable rule (`HOUSE_DESIGN_STANDARD_2026-11-20.md`; corpus agent).
- The closest rulings all keep a control in place and grey it:
  - the offline rule ("the button stays in place but greys out … It is never hidden … `aria-disabled`, so screen readers say why");
  - 2026-11-13 "WORSE OFFERS GREYED, NOT HIDDEN";
  - the camera already disables the same switch while recording (`disabled={recording}`).
- Hiding it would move the shutter row under the guest's thumb. The code takes care to prevent that: "never moves the shutter under the guest's thumb".
- The **active** half stays filled (Photo, or "Snippet · 5 s" in place of "Snippet"), so the switch itself says what is locked.
- This is **not a 🔒 plan lock** (§D3). Use no padlock: a padlock means "pay to open".

### 3.3 Should the server enforce it? Yes. A 9-second clip should **not** complete a 5-second challenge.

The camera can't make a wrong shot, so a mismatch only comes from a hand-built POST, an uploaded file, or an old cached client. Without a server check, Memories and the live wall would label a photo as the answer to a "5-second greeting".

**Change in `papic_complete_mission`:**

- When `p_capture_id` is set, read the capture's `media_type, duration_ms`.
- `RAISE` if `media_type` does not match `m.capture_kind`.
- For clips, `RAISE` unless `duration_ms` is within a small tolerance of `clip_seconds*1000`, **on both sides**, because early stop is ruled out (answer 1). The tolerance covers encoder and timer jitter. It is a technical value, not a money number; record it as a named constant in both the SQL and `lib/`, with its reason.
- **A clip cut short does not complete the challenge.** That covers a phone call, the app going to the background, or the camera dropping out. The shot still lands in the event's photos (it is a pool shot), and the guest sees "That one stopped early — try again." The challenge stays armed.
- This is still one function. `completeMission` already turns a RAISE into `null` → `{ ok:false }`.
- The guest's message must say why: "That challenge needs a 5-second snippet." Today it says "Couldn't save that one". Add an `error` code to the route.

**Leave the capture routes as they are.** `guest-capture` and `seat-capture` keep their 10 s ceiling. The per-challenge rule belongs at completion, because a capture is a pool shot first (DECISION_LOG 2026-07-23 "POOL-METERED").

---

## 4 · Every place the format is chosen or shown

| Surface | File | Today | Needs | Drawing? |
|---|---|---|---|---|
| Camera switch, while armed | `papic-guest-capture.tsx` (`data-tour="camera-mode"`) | Free switch | Disabled, with the locked half reading "Snippet · 5 s" | **Yes (A)** |
| Camera recording countdown | same file (REC bar, ring, "Recording… Ns left") | Counts from 10 | Counts from N | Part of A |
| Armed indicator "Next shot: …" | same file | Prompt only | Prompt plus format | Part of A |
| Challenge pill rows (`hint`) | `papic-challenge-panel.tsx` `ChallengePill` | "Prompt · Clip" / "Prompt · Photo" / nothing | "Prompt · Snippet · 5 s" / "Prompt · Photo", always shown. It never says "Clip" (2026-09-22). | Part of A. The offline drawing `supplier_offline_v13_2026-11-24_fable.html` already shows "Prompt · Photo" rows, so this is a word and seconds change. |
| Couple's list | `couple-challenges-manager.tsx` `KIND_LABEL` | "Photo" / "On camera" | `challengeFormatLabel` | Word change, **no drawing** (fix to a drawn page) |
| Couple's library picker rows and filter | `_components/challenge-add-sheet.tsx` (`'Clip' : 'Photo'`, `"Photo or clip"`) | Clip/Photo | "Snippet · 10 s"; filter "Photo or snippet" | Word change, no drawing |
| **Couple "Write your own"** | `challenge-add-sheet.tsx` (prompt input) → `createCoupleChallengeAction` | Text only | **New control:** a required format `PickMenu` with exactly four choices and no default: Photo · Snippet · 3 s · Snippet · 5 s · Snippet · 10 s. The choices come from `CHALLENGE_SNIPPET_SECONDS`. | **Yes (B)** |
| **Supplier challenge creation** | `vendor-challenge-section.tsx` → `createVendorChallenge` → `papic_create_vendor_challenge` (gains `p_capture_kind`, `p_clip_seconds`) | Text only | Same control as B | **Yes (C)**. No drawing of this screen exists at all (corpus agent). |
| Couple's approval of a supplier challenge | `reviewVendorChallengeAction` rows | Prompt | Prompt plus format, so the host approves the format too | Part of C |
| Run-of-show moment cards / clock | `lib/papic-ceremony-sequence.ts`, `lib/papic-challenge-clock.ts` and their screens | Kind carried | Label via the formatter | Word change, no drawing |
| Admin library | **No screen exists** | — | None for now. Seconds are set in `lib/papic-challenge-pool.ts`. A screen would be new scope (owner: "nothing new without the owner's word"). | Not unless asked (Q4) |
| Live wall, Memories | `lib/live-wall.ts`, `lib/event-memories.server.ts` | Prompt plus the real capture | None | No |

**Screens that need a Fable drawing and the owner's OK before building:**

- **A · The armed camera.** Locked switch, countdown from N, the indicator line, and the pill row hint, in both portrait and full screen. Extend `prototypes/papic_camera_complete_2026-10-24_fable.html`; don't redraw it.
- **B · The couple's "Write your own" row with its format picker.** Extend `prototypes/papic_controller_one_page_2026-10-23.html` ("+ Add your own … Up to 280 characters").
- **C · The supplier's "write a challenge" form, plus its format on the host's approval row.** There is no drawing to extend, so this is new.

Everything else is word-only alignment on already-drawn pages, which is exempt under `design-and-wiring.md` §A1.

---

## 5 · The seat camera

**On `main`:** the seat is the same component, `PapicGuestCapture` with `seat` set.

- `useGuestChallenges({ …, off: !!seat })` never fetches.
- The pill is hidden with `!exhausted && !seat`.
- The reason given is that challenges are "a guest's game": completions are keyed by `guest_id` from the guest session.
- A seat posts through `app/api/papic/seat-capture` → `recordSeatCapture`, with its own budget (DECISION_LOG 2026-07-23 "a Papic One dedicated camera clearing a challenge draws its OWN 250-pt budget").

**The live-fault branch** (`claude/papic-send-stuck-44b616`, not on GitHub; not reviewed here) reportedly lets a seat show the event's challenges as **prompts** via `fetchSeatChallenges`, with no completion.

**Ruled (answer 3, "yes"):** apply the same lock on the seat once a seat "arms" a prompt. It is one camera component, so the lock comes for free if `lockedMode`/`clipCapMs` derive from one `armedChallenge` source on both paths. A prompt that asks for a 5-second greeting should not let the seat shoot a 10-second clip, even with no completion record. Without a completion there is nothing to enforce on the server; the lock is guidance only.

- Build the lock in the shared component, not per lane.
- When that branch merges, `fetchSeatChallenges` returns the same `capture_kind` + `clip_seconds` fields.

---

## 6 · Questions for the owner: ANSWERED 1 Dec 2026

The owner answered all four: **1 no · 2 yes, undefined stays 10 s · 3 yes · 4 lengths 3, 5, 10.** The questions are kept below for the record. No owner question is left open.

1. **Can a guest stop a challenge snippet early?** "Locked at 5" could mean exactly 5 s, or up to 5 s. Recommendation: exactly N. The clip runs to N and Cancel throws it away. The cost is known, and the server check is simple.
2. **What seconds for the 13 library clips whose prompts name none** (table in §2.4), and is the Pabati greeting (`pabati`, id 5) **5 s**, following your example? Default if you don't rule: 10 s for all of them (today's behaviour), and 5 s for the greeting.
3. **Seat camera:** when a seat shoots for a challenge prompt, does the same lock apply? Recommendation: yes.
4. **Which lengths can a couple or supplier pick:** any whole second from 1 to 10, or a short list (for example 3 · 5 · 10)? A short list keeps the board readable. Every value maps to the existing credit table, so no price is invented either way. (No admin library screen is planned unless you ask for one.)

Already answered by the corpus, so not asked:

- The person-facing word is **Snippet** (2026-09-22).
- The cap stays **10 s** (2026-07-22 §0).
- Pabati is retired (2026-08-21/23).
- The cost follows length (2026-08-11).
- Supplier challenges need the host's approval tap (2026-08-26).

---

## 7 · Phased build list

| Phase | What | Files | Gate |
|---|---|---|---|
| **0 · Corpus** | Paste the §8 row into DECISION_LOG, plus a Games spec §9.2 note ("each challenge names Photo or Snippet · 3, 5 or 10 s"). Fix the stale "5000ms" `duration_ms` comment in the next migration. | corpus `DECISION_LOG.md`, `0012_papic/Papic_Games_and_Vendor_Missions_Spec_2026-07-21.md` | None. The owner's answers are in. |
| **1 · Migration** | `clip_seconds` on both tables; backfill (§2.4); narrow the `pabati` CHECK; `capture_kind` NOT NULL on missions; `papic_guest_missions` drop+create with `clip_seconds`; timed-clock reader; `ensure_papic_auto_missions` writes `photo`; `ensure_papic_board` copies `clip_seconds`; `papic_create_vendor_challenge` gains format parameters; `papic_complete_mission` checks the match. Pool `seconds`, generator, guard test. | `supabase/migrations/<new>.sql`, `lib/papic-challenge-pool.ts`, `lib/papic-challenge-sql.ts`, `lib/papic-challenge-pool.test.ts`, `tests/db/*challenges*.db.test.ts`, `tests/db/ugat-concept.baseline.txt` | `do-not-auto-merge`; Ship's SHIP, then the controller's GO |
| **2 · Readers** | `GuestMissionRow.clip_seconds`; `challengeFormatLabel` (one formatter); clock and ceremony carry it; route returns the reason code for a refused completion. | `lib/papic-missions.ts`, `lib/papic-challenge-clock.ts`, `lib/papic-ceremony-sequence.ts`, `lib/papic-challenge-picker.ts`, `app/api/papic/guest-missions/route.ts`, `app/api/papic/guest-complete-mission/route.ts`, `lib/papic-games.ts` | Phase 1 live |
| **3 · Create paths** | Couple write-your-own and supplier create send a format. Copy paths (`addLibraryChallengeAction`, `deleteCoupleChallengeAction` re-insert, ceremony) copy `clip_seconds`. | `app/dashboard/[eventId]/studio/papic/actions.ts`, `lib/papic-games.ts`, `app/vendor-dashboard/clients/[eventId]/actions.ts` | Drawings B, C approved (UI half) |
| **4 · Camera lock** | `ArmedChallenge` carries the format; `lockedMode` / `clipCapMs`; disabled switch; countdown from N; hold path off while armed; restore the pre-arm mode on disarm; the shot carries `missionId` so uploads can't complete. Seat shares the lock. | `app/papic/guest/_components/papic-guest-capture.tsx`, `papic-challenge-panel.tsx`, `lib/papic-upload/*` (shot record), `app/dev/papic-camera-lab/lab-challenges.tsx` | Drawing A approved |
| **5 · Screens and words** | Pill hint, couple list (`KIND_LABEL` → formatter), add sheet words and filter, approval row, B and C forms. | `papic-challenge-panel.tsx`, `couple-challenges-manager.tsx`, `_components/challenge-add-sheet.tsx`, `_components/challenge-card-row.tsx`, `vendor-challenge-section.tsx` | Drawings A–C; 375 px light and dark plus desktop screenshots |

**Overlapping files** (one builder at a time):

- `papic-guest-capture.tsx`: large and hot. The seat branch touches it too, so land that branch first.
- `papic-challenge-panel.tsx`.
- `studio/papic/actions.ts`: 1 838 lines, shared with every Papic studio scope.
- `lib/papic-missions.ts`.
- `lib/papic-upload/*`.
- `lib/papic-challenge-pool.ts`, and the generated seed that goes with it.
- Any open PR that edits `papic_guest_missions` or `papic_complete_mission`.

Phases 1 and 2 can be one builder. Phases 4 and 5 can be one builder once the drawings are approved.

---

## 8 · The DECISION_LOG row (ready to paste into the corpus)

| Date | Decision | Why-or-affected-files |
|---|---|---|
| 2026-12-01 | **EVERY PAPIC CHALLENGE NAMES ITS EXACT FORMAT, AND THE CAMERA LOCKS TO IT.** Owner, verbatim: *"for the papic challenges. we can also preset what they need for that challenge. example 5 second greeting video. so this should be a 5 second snippet. cannot use other settings. locked at 5."* · *"if it is a photo, a snippet (how many seconds) it needs to be specific. so all challenges will be created like this."* Follow-up rulings, same day: (1) **no early stop**, a challenge snippet runs the full length; (2) the greeting is 5 s, and **a challenge whose prompt names no length is 10 s**; (3) **the seat camera locks the same way**; (4) **only 3, 5 or 10 seconds**. A challenge is **Photo** or **Snippet · 3/5/10 s**. While it is armed, the Photo ⇄ Snippet switch is greyed out in place (not hidden), holding the shutter in Photo does not record, and the countdown starts from N. The server refuses a completion whose shot is the wrong kind or the wrong length. A clip cut short still lands in the event's photos but does not complete the challenge. The cost follows the existing length table (2026-08-11); no price moves. The person-facing word is Snippet (2026-09-22). The clip cap stays 10 s (2026-07-22 §0). | Study + plan: code repo `docs/studies/papic-challenge-format.md` (branch `study/papic-challenge-format`). New column `clip_seconds` on `papic_challenge_library` + `papic_missions`; the last `pabati` value is retired from `papic_missions`. Drawings needed: the armed camera, the couple's write-your-own format picker, and the supplier's challenge form. |
