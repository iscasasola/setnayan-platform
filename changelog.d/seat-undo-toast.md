## 2026-12-05 · fix(seat plan): the bulk Undo stays long enough to use and stands above the "To seat" tray

Owner, 5 Dec: *"Yes, fix it"* — two faults on the live seat plan at 390 px after People step → Arrange ▾ → Clear all seats.

- **Life.** The "Cleared N seats · Undo" toast had the 6-s life of every action toast (~5 s once risen), too short for an
  Undo that puts back every seat. `PeekToast` gains `lasting` → `PEEK_TOAST_LASTING_MS` (10 s), and a lasting toast does
  not leave while the pointer, a finger or focus is on its Undo. The seat plan's bulk changes (Clear all seats · Seat
  everyone again · an accepted Auto arrange — all `autoRun`) draw ONE toast object, `autoRunToast`, which is lasting.
  The 6-s action toasts elsewhere are unchanged: they are undo WINDOWS (the guest list and the supplier's tasks commit
  at exactly `PEEK_TOAST_ACTION_MS`), so they are not held.
- **Place.** `.sn-m-toast-place` stood on `--sn-thumb-clear` (the thumb row's fixed height), so the toast covered the tray
  drawn over the row. It now stands on `max(--sn-thumb-clear, --sn-thumb-room)` — the room the tray, the row and every
  card over the row measure and publish (`lib/thumb-room.ts`). One rule, in globals.css; no per-screen nudge.
- Guard: `seating/_components/the-bulk-undo-stays-and-clears-the-tray.test.ts`; `lib/the-toast-rises-from-the-bottom.test.ts`
  follows the new rule. Lab: `/dev/guests-lab?gview=seats&cleared=1`.

SPEC IMPACT: None (bug fix inside the shipped seat plan and the shared toast's placement; MOTION_STANDARD's "above the
thumb row" now also clears what rides on the row).
