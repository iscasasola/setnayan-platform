## 2026-12-02 · feat(seat plan): People step — fill a table from one sheet: search anyone, Move here, Seat all here

Seat plan in three steps, PR D (owner approved the drawing 2 Dec; specs `prototypes/seat_plan_simple_2026-12-02/`, People step). Open a table (a card in List, or a table on 2D in People, which raises the same sheet) and fill it:

- **Search anyone, seated or not.** Someone seated at another table shows "At Table 4" and a **Move here**; someone not seated, a **Seat here**. Both are the plan's own drop (`dropSeat` → `planSeatDrop`): their +1s come along, a locked seat says so, and the line after carries its Undo. The list stays open for the next name.
- **Filter Not seated by Group or Role** (the house pill selector, then the value's dropdown with how many people each holds). Group and role are the guest list's own; the role is in the couple's words (`guestRoleLabel`, built on the server so the editor's chunk stays the same size).
- **Seat all here.** Whole units only, in order; a unit too big for the chairs left is skipped and smaller ones after it still sit. The button says "Seat all 6 here" or "Seat 4 of 6 here"; the line after names who did not fit ("Still to seat: Ana R., Ben C."), with one Undo. One planner, `planSeatAll` (`lib/seat-list-drop.ts`), is asked by the sheet and by the server.
- **No new write path.** Seat all goes through the shipped `assignGroup`, which now takes optional `units` and seats whole units only, so a +1 is never split from their guest at the last chair. Without `units` it works exactly as before.
- Auto arrange's preview-then-accept and the 27 Nov table cards are unchanged. The old "Add a guest ▾" toggle on the risen table is replaced by the always-open Add people block.
- **Tests:** `lib/the-table-sheet-fills-a-table.test.ts` (5 tests; sabotages in its header seen red). The seat suites stay green.

SPEC IMPACT: None. It builds the owner-approved drawing and the build plan's People step as written.
