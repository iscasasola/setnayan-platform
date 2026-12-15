# QA walk — host seating and guest list (15 Dec 2026)

Everything built for Guests › Plan, the guest list file and the seating prints since 17 Nov (169 merges, #9083–#9101 today),
checked three days before the first wedding.

**How it was run.** As `2026-12-15-plan-chairs`: the real `GuestsScreen` + `SeatingEditor` bundled with esbuild into a static
page (`Providers`, `next/*` and `'use server'` actions stubbed, Tailwind from `app/globals.css`), on the dev lab's room
(`app/dev/guests-lab/lab-seat-joins-room.ts`): a 20-seat both-sides serpentine with pieces of 4 · 5 · 5 · 6, a joined run of
three long tables, five rounds, 10–15 people to seat, one locked seat. The lab's seat store (`lab-seat-done.tsx`) was
extended in the harness only, so table adds, flips, turns and removes are kept and a pose write can be made to fail.
Playwright at **390×844 touch** and **1280×800 mouse**; both gave the same answers (`walk-*.txt`). 237 test files of the
area: all pass.

| # | Flow | Answer |
|---|------|--------|
| A | Edit → Done with nothing changed; an empty chair in view → Pick a guest → search → seated; the changes sheet → Discard; a seated chair → card → Remove → Done | "Done. Others can edit the plan now." · "Benigno → Table 3 · seat 10", chip "1 change" · "Discard 1 change?" → "Changes discarded" · "Saved. Others can edit the plan now." |
| B | Tables step: hold and drag a round table (touch: 520 ms hold; mouse: press and move); pick → Turn, Seats − / +, More; a serpentine → Flip, More; Done | moved and counted; "Table 3 turned · Undo"; 10 → 9 → 10 chairs; More lists name · kind · People · Swap places · Join · Remove; the flip mirrors all four pieces and they still meet; saved |
| C | + menu: Auto arrange · Clear all seats · New table… | "who moves? … 1 locked seat stays either way"; "Clear all seats? 40 guests come off their seat … Locked seats 1 · Keep them" → "Cleared 40 seats · not saved yet", the locked chair still taken; "Table 8 added · Undo" |
| D | A table's sheet: rows (Seat n · Move · Take off), Seat a guest, Clear this table; select a row, drag a name to an empty row, onto a seated row (swap asks), the locked guest refused | as `2026-12-15-table-sheet-seats`, unchanged after #9101; "Table 3 cleared · 5 to seat · 1 locked stays · not saved yet" |
| E | "15 not seated" | opens Guests on those 15 |
| F | Room step: the room menu (Room size, Dance floor, Speakers …); a tap on a table there | menu opens; the table offers "Edit in Tables" |
| G | 3D | the room draws (one canvas, no error), the serpentine's chairs along the curve on both sides |
| H | Seat numbers of the 4·5·5·6 serpentine | the open table's rows 1–20, the Guests' map mark, the plan's ringed chair and the engine's walk (`unitChairs`) agree on all 20; the 3D room's walk (`roomUnitWalks`) is the same list; the server's `chairNumbering`, the A3 plan's roster and the blank seating sheet's lines (blank and with names) are the same order, chair 1 and chair 20 marked at the same ends |
| X | Excel: `guestListWorkbook` (120 and 320 guests, 14 and 34 tables) → edited with exceljs (a Table cell changed, emptied, misspelt case, an unknown table, a full table, a new typed row) → `readGuestWorkbook` → `planGuestImport` → `planSeatChanges` | untouched: everyone "same", no seat change. Edited: "Move from Table 2 to Table 1", "Take off their seat …", "Seat at Table 2" for the new row, and three plain problems (full · full · no such table). 320 guests: 357 kB (the upload takes 1 MB) |

## Fixed here

1. **A Flip (or Curve / S-curve) whose save failed left the serpentine drawn apart**, its broken spots waiting for Done.
   Found with the pose write made to fail: "Couldn't save that — please try again", then pieces 2 and 4 stood off their
   joints, "2 changes", and More said "Its pieces don't meet end to end". Now every piece goes back, spot and angle.
2. **The event's own downloaded list was refused past 200 rows** ("up to 200 at a time, please split it"), so a list past
   200 people could not make the Excel round trip. The 200 now counts what a run adds, changes or moves.
3. "1 locked stay" → "1 locked stays".

## Not verified here

The harness always holds Edit, so taking the lock from view, "someone else is editing", and a turn that ended were not run
live. The guest card's body, the passes and the print routes read the server: their numbering was checked at the data
layer (`chairNumbering` against the editor's walk), not on a rendered pass. 3D was run in headless Chromium's software
WebGL (dark, but drawn). A real iPhone and WKWebView were not run. The dev lab's own Flip still springs back: its seat
store keeps no pose write (a lab stand-in, not the app).
