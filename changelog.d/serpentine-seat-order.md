## 2026-12-14 · fix(seating): a joined table's chairs are numbered end to end, and every surface says the same number

Owner, 14 Dec 2026, on serpentine 1A ("1 of 20", four curved pieces snapped into one S): *"That is seat number 1 but it is located at the center"*.

- **Root cause:**
  - A chair's number on a joined table was never walked along the run.
  - The seat plan (the open table's "1 … 20", "Seat a guest in chair n", Seats › List, the first free chair) put the pieces in their STORED order (`sort_order`), then each piece's chairs from its own left tip, whichever way the piece faced. On 1A the piece stored first is the bottom one, and its chair 0 is at its joint, so "chair 1" sat in the middle of the run.
  - The guest surfaces (the pass, the ticket, the print pack, `/[slug]/seat`, the guest card) printed the raw `seat_number + 1`. That is the chair's index on its own PIECE, so a four-piece serpentine had four "Seat 1"s.
- **The one reader:** `lib/seat-plan-engine/chair-order.ts`.
  - `unitChairs` gives a table's chairs in walking order. For a serpentine it uses the chain order (`orderUnitMembers`; the end stored first leads), and enters each piece from the end that meets the piece before it. It numbers the outer arc first, then the inside chair. A joined set runs along the run, and a table turned against the run is read from its far end. One table keeps its own order.
  - `chairNumbering` and `storedPoseM` build on it.
  - On the server, `readChairNumbering` (`lib/chair-numbers.server.ts`) reads the tables as saved and numbers them with the same reader.
- **Every surface reads it:**
  - the seat plan: `chairsOf`, `chairAt`, `firstFreeSeat`, `freeChairsOf`, the move and seat words, the guest-card plan's `seatOf`, and the found-guest pill
  - Seats › List, through `SeatListSeat.n`
  - the guest card and its "As they will see it" preview
  - `/[slug]/seat`
  - the ticket and pass card (`readTicketSeats`)
  - the print pack's passes (`loadPrintSet`)
  - the printed plan's roster (`seatPlanPrintModel`, `room`)
- **The server fills free chairs in the same order.** When a unit's seats change (`planUnitResize` from `writeUnitSeats`), it takes free chairs in walking order (`unitResizeWalk` → `UnitMemberChairs.walk`), so "the next free chair" is the chair the plan calls the next number.
- **Stored data:** none changes and nothing is migrated. `event_seat_assignments.seat_number` stays the chair's index on its own piece, so nobody moves chair. Only the number SAID for a chair on a joined table changes. On a 20-seat, four-piece serpentine, 8 of 20 chairs get a new number when the pieces happen to be stored in chain order, and up to all 20 when they are not. A single table with a removed chair now says the same number everywhere: the open table already skipped the removed chair, and the pass now does too.
- **Guards:**
  - `lib/seat-plan-engine/a-serpentine-is-numbered-end-to-end.test.ts`: 3- and 4-piece serpentines (S and Curve, grown off either tip, every stored order, one side and both sides). Chair 1 is at an end, the last chair is at the other, and each next number is the next chair along.
  - `lib/every-chair-number-reads-the-walk.test.ts`: every surface reads the one reader.

SPEC IMPACT: Seat plan, chair numbering. A joined table (serpentine or joined set) numbers its chairs 1 … N in walking order, from one end of the run, on every surface. `seat_number` stays the per-piece chair index. Printed passes or place cards made before this fix may carry a different number for a chair on a joined table, so reprint them.
