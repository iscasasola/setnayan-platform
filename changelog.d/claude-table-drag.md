## 2026-12-15 · fix(seat plan): a plan whose editing turn ended opens again on a touch — no more "try again in a moment" for ever

Owner, 15 Dec 2026 (the Mac app, three days before the first real wedding): *"again. i cannot drag the tables"*. Every press on the plan said "✓ The seat plan could not be opened for editing — try again in a moment", and only a reload got out.

- **The dead end.** The window was editing, then went quiet past the server's 90 s line: the Mac app hidden, the laptop asleep, the phone locked. The heartbeat then answered `lost` (or a write was refused for the lock). The hook set `why: 'held'` with no holder name and no heartbeat. So the "Take over" timer never started, `lockTakeable` never asked the server again, and `sayEditFirst`, with nobody to name, said the generic line as a ✓ notice. This was reproduced in Chromium with the shipped editor and a stubbed lock: on main it is the exact line from the owner's screenshot, with no further lock call.
- **The fix** is in `use-seating-lock.ts` and `seating-editor.tsx`:
  - A turn that ends with the holder unknown is now `why: 'lost'`.
  - `touchAsksAgain` decides whether a touch asks again: `lost`, an unnamed `held`, `failed`, `elsewhere`, idle and stale all ask again. A press then asks the server, which hands the plan back to this person (`refreshed`), takes it from a holder who went quiet (`took_over`), or names who has it.
- **Refusals look like refusals.** `sayEditFirst` now says its refusals with `sayRefused`, never a ✓. The words are:
  - someone holds the plan: "Ana is editing the seat plan — it opens for you when they tap Done."
  - the lock can't be reached: "…could not be opened for editing — check your connection, then tap the plan again."
  - view-only access: the existing words.
- **"Editing." gives way to the real answer.** A touch says "Editing." before the server replies. If the reply is no, that line is replaced with the refusal. If a later reply is yes, a standing refusal gives way to "Editing.".
- **An acquire that never answers** (the app woke up on a dead connection) or that throws now counts as a failure after 15 s (`ACQUIRE_GIVES_UP_MS`). Before, it held the lock in "Opening…" until a reload.
- **When a co-planner goes quiet past 90 s,** the status line says "Ana stopped editing — tap the plan to take over" and the view row's Edit button reads Take over.
- **A refused write** now says "Editing paused — this window was away, or someone else has the plan now. … Tap the plan to go on." It no longer blames "another co-host".
- **Guard:** `seating/_components/a-plan-whose-turn-ended-opens-on-a-touch.test.ts`. It fails on main and passes here.
- No migration. No server action. Chair placement is not touched.

SPEC IMPACT: None. This restores the shipped rulings: the first touch takes the lock (2 Dec), and the newest claim keeps the edit (7 Dec).
