# Handoff: countdown video (written 2026-12-08, for the next account)

Written by the session "Prenuptial countdown video". Re-measure every line before acting on it (`gh pr view <n>`). A handoff is not evidence.

## What the owner decided (7–8 Dec, all in specs DECISION_LOG row 2026-12-07 "COUNTDOWN VIDEO")
- **Product:** a 5:00 countdown video for **Event Ultra only**, made from **60 photos**, in **16:9 / 4:3 / 9:16**, and **silent** (the DJ plays the music).
- **The file:** kept **until the event day**, sent to the booked lights-and-sounds supplier. It opens **1 month before** the event. It is part of **step 2** of MASTER-PLAN-2026-12-06.
- **The look:** a polaroid collage on ivory; a Fraunces Light M:SS clock at the top right with a gold colon and a gold hairline; the last 10 s as single numerals on espresso; the couple's names with a gold "&" at 0.
- **Staying on the page:** the owner said *"Yes, add both"*: keep-awake + pause-and-resume. A paid server render was not chosen.
- **Photos cost Papic credits:** owner: *"60 photos… like 60 credits… event ultra has papic credits, they can upload their photos safely."* Gallery picks are free; making the video is free; uploads land in the Papic library.
- **Duplicates:** owner: *"can we detect if there are dupes?"* Yes: copies are caught before upload; look-alikes are flagged, never removed without the couple.
- **The Mac tool:** the owner said *"Yes"* to it being the team's in-house backup once the web version is live; **any look change goes into both**; it *"can run by itself independently"* (no credits, no website).

## ✅ Answered 8 Dec: owner said "1 credit" (a countdown-only exception to ×3; posted on PR #8846)
**1 credit or 3 per uploaded countdown photo?** The owner said "60 photos… like 60 credits" (= 1 each). But his shipped rule of 2026-10-26 says *"3 credits for photo if uploaded. So you multiply it by 3 always"* (`PAPIC_UPLOAD_MULTIPLIER = 3`, `lib/papic-cameras-pure.ts`), which would make 60 uploads cost 180. The controller's order said 1 and was wrong to: it contradicted the shipped rule. The cloud builder caught it and is holding the credits work. Ask the owner, then post the answer on PR #8846.

## The website build: three stacked open PRs (none merged, none live)
| PR | What | Branch |
|---|---|---|
| #8845 | page, photos, Event Ultra gate (migration; `do-not-auto-merge`) | `claude/brave-turing-rq1qca` |
| #8841 | renderer (collage, clock, three shapes, 5 min) | `claude/brave-turing-rq1qca-render` |
| #8846 | file kept until the day ends, download, send to supplier, sweep (migration; `do-not-auto-merge`) + **keep-awake/pause-resume (commit `1bb80eae3`)** | `claude/brave-turing-rq1qca-share` (contains all three) |

- **Merge order:** #8845 → #8841 → #8846, by the **GitHub session** (owner, 7 Dec: *"Wait on github"*). Each PR has failing checks; the ones read so far are stale generated maps (`lib/ugat/screens.generated.json`, the FK-behaviour map, exposure freeze) that the builder left for the merge step. Not every log was read.
- **The cloud builder** "Countdown video: keep awake + pause and resume" works on #8846's branch. Orders and answers are PR #8846 comments: keep-awake ✅ done; **duplicates: told to build now**; **credits: HELD for the owner's 1-vs-3**. Cloud sessions cannot message back, so read their `STATUS:` comments with `gh pr view 8846 --comments`.
- **Not verified by the builder:** a real iPhone, the Capacitor WKWebView's `navigator.wakeLock`, a real tab switch or screen lock, a real R2 upload, a real supplier send, the sweep deleting a real object.
- **Where it lives once merged:** Event dashboard → Memories → "Countdown" (`/dashboard/<event>/memories/countdown`). Setnayan.app (desktop) and the iPhone app load the live site, so they get it with no app update.
- **After merge:** test it inside Setnayan.app on the Mac and in the iPhone simulator.

## The Mac tool (works today, on the owner's Mac only)
- **App:** `/Applications/Setnayan Countdown.app`. Drop a photo folder on it, give names, pick shapes; MP4s go to `~/Desktop/Countdown <date>/`. 305 s, about 2 min per shape, about 60 MB each, silent, H.264.
- **Source** (untracked, not on GitHub): `build-sessions/countdown-maker/` (`render_countdown.py`, `Setnayan Countdown.applescript`, `make_app.sh` (rebuild + install), `fonts/`). The Fraunces TTFs are variable fonts that default to weight 900, so the code sets 300.
- **Skips duplicate photos:** same pHash as `lib/perceptual-hash.ts`, threshold 10 bits. Measured: copies 0–4, the closest different photos 18. It keeps the larger, plainer-named copy.
- **Keeps the Mac awake** while rendering (`caffeinate -w`); closing the lid on battery still sleeps it.
- **Tested** with stock sample photos and planted copies; not yet with the owner's own prenup photos.

## Loose ends
1. **Specs corpus `DECISION_LOG.md` has UNCOMMITTED edits.** They are this session's countdown row and others' edits made before it. They are not on Setnayan-specs `main`. The builder asked for the row to land. Commit and push it deliberately, after reviewing the whole diff, since it is not all this session's.
2. **`build-sessions/MASTER-PLAN-2026-12-06.md`** has the countdown line under step 2 (untracked file).
3. **The Mac tool's source exists only on this disk.** Push it to a docs branch if it must survive a machine change.
4. **Follow-up, not urgent:** move the three hand-rolled wake-lock copies (`wall-projection.tsx`, `floor-clock.tsx`, `lib/papic-upload/browser.ts`) onto the new `lib/screen-wake-lock.ts`.
