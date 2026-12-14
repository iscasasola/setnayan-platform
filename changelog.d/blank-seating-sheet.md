## 2026-12-15 · feat(prints): the blank seating sheet — a numbered line for every chair

Owner, verbatim (14 Dec 2026): *"is there a way to print the seatplan with blanks so i can list it?"* Built as drawn in
`build-sessions/2026-12-15-blank-seating-sheet/` (board-1 … board-5); built pages beside it as `built-1.png` … `built-3.png`.

- **One more free print from the seat plan** (`lib/print-blank-seating.ts`, `layoutBlankSeatingSheet`): page 1 is the room (stage,
  dance floor, doors, every table with its chairs and the name it shows) with an index of which page lists each table; then a box
  per table with one numbered line per chair. Six 12-seat tables a page; a serpentine, or any table of 13 to 24, takes a full row in
  two columns; 25 or more continues in the next row. Linked tables print as one box, the sweetheart gets a 2-line box, a removed
  chair prints no line. Lines and box edges are solid black 0.75 pt.
- **The lines come from the seat plan's own roster** (`seatPlanPrintModel`), so the serpentine walking-order fix flows through
  untouched. `SeatPlanPrintUnit` gains `shape`. `unitPlanName` keeps a table's letter ("12A", no longer "12").
- **Names:** Blank lines (default) · With names so far — a seated guest's name on their own chair's line; nothing else moves. Not
  saved: it rides the address. A helper not given the guest list gets Blank lines only, and the sheet says why.
- **Paper:** A4 (default) · Letter · Long bond (8.5 × 13 in), the Share documents' list (`SHARE_PDF_DOCUMENT_PAPERS`).
- **The route:** `/dashboard/<id>/seating/print?sheet=blank&names=0|1&paper=a4|letter|long&format=pdf|preview&page=N`. A seat plan
  that could not be read is a 503 in words, never a blank-looking sheet; a refused guest read for names is the shipped 503.
- **The report's head and foot are shared** (`lib/print-report.ts`: `reportTitleBlock`, `reportRunningHead`, `reportPageFoot`);
  `layoutReport` draws through them, unchanged.
- **Three ways in:** Seat plan › Share menu ("Blank seating sheet", saves Blank lines on A4) · Guests › Seats › Share or print
  (`guestsShareItems`, with Paper ▾) · Studio › Prints (`freePrints`; Names and Paper on its slide, the picture redraws).
- Not drawn yet: the serpentine "1" and "20" end marks on page 1 — the walking-order reader is not on main yet. Page 1 leaves out
  booths, signs, tunnels, trusses and standing pieces (the A3 seat plan still prints them).
- 🔒 `lib/print-blank-seating.test.ts`; `a-print-says-why-it-has-no-names`, `free-prints`, `guests-share-or-print`,
  `every-print-carries-setnayan` extended.

SPEC IMPACT: Low — a new free print (`blank-seating`) in the seating prints; no schema, no price, no setting saved.
