## 2026-12-04 · fix(seat plan): five small faults from the #8695 walkthrough

- A full table's group button no longer reads "Seat 0 of 1 here": it says "This table is full", or "Not enough seats here" when the group doesn't fit (`seatAllButtonWords`).
- A placed table's shape reads "Round", not "Round (10 seats)" on a 4-seat table: `TABLE_SHAPE_WORD` in the table sheet's picker button, the side list and the table rows. The picker's options keep the full label.
- The List card and the table sheet use the name the table shows (`nameOf`, e.g. "Barkada"), the same as the side list and 2D, not the stored "Table 2".
- A table deleted and then left within the Undo window is saved: held deletes are written before the editing lock is given back (`useSeatingLock` `beforeRelease`, on Done and on leaving). Before, the lock went back first and the server refused the delete.
- Seat − moves the guest in the top chair down into the highest empty chair, then removes the top chair (owner 4 Dec, "Move them down"), so a 3-seat table never lists a guest in "Seat 4". A locked seat is never moved: then − takes the highest empty chair, as before (`seatCounter` `moveDown`).

SPEC IMPACT: None — the counter's rule changed by owner decision (4 Dec 2026); the rule's home is `lib/seat-counter.ts`.
