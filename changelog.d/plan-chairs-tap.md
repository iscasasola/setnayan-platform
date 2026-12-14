## 2026-12-15 · feat(seating): Guests › Plan — tap a chair to add, swap and remove a guest

The guest card (Remove · Swap), "Pick a guest", the "Swap A (Table x) with B (Table y)?" question and "Clear this table"
were built but unreachable from Guests › Plan (`roomOnly`: the chairs took no tap). Now, using only the shipped pieces:

- Tap a **seated chair** → the guest's card with Remove · Swap. Remove is a waiting change; Swap picks the guest up
  ("Seating Vic Reyes — tap a table or a chair", Move to table… · Cancel). Next chair: empty → move; seated → the
  "Swap … ?" question, then the trade (+1s follow the existing unit rule). Locked seats are refused.
- Tap an **empty chair** → "Table 3 · seat 10 · Pick a guest" (searchable).
- A picked guest gets **Move to table…** (the existing table picker); tapping a table moves them to its first free chair.
- The **open table** sheet: Move (⇄) and Take off (✕) on each seated guest, and **Clear this table** with its ask.
  In Edit, a table's More › People opens the same sheet.
- In view, any of these takes Edit first (as "＋ Seat a guest" already did). Every change waits for Done; Discard puts it
  back; each says its one line ("Tess → To seat (was Table 3)").
- Fixes: "Locked · Unlock to move" now wears the refusal look (it showed a ✓); the serpentine is named like a round
  table ("Open Table 2, 5 of 5 seated"); a finger's tap no longer closes the sheet it just opened (its follow-up click
  is swallowed once) — the serpentine's missed touch taps.
- Nothing new on the server. Guards: `lib/the-plan-chairs-take-a-tap.test.ts` (new); re-aimed with reasons:
  `lib/a-seat-unit-moves-as-one.test.ts`, `lib/the-plan-opens-to-look.test.ts`, `lib/seats-2d-is-the-room.test.ts`.
  Walk + screenshots: `build-sessions/2026-12-15-plan-chairs/`.

SPEC IMPACT: amends "SEATS 2D IS THE ROOM" (owner 2026-11-01) — in Guests › Plan a TAP on a chair is now the chair's
(guest card / Pick a guest); a drag on a chair still pans the room, and a table top's tap stays the table's.
