## 2026-11-29 · fix(seats): auto arrange never moves the couple; the guest card's seat map names only booked suppliers (walkthrough 29 Nov, N2 · N10)

Guests › Seats, two faults from the 29 Nov live walkthrough.

- **N2 · Auto arrange never moves the couple.** "Seat everyone again" read "33 of 33 seated" while 35 sat. Its diff carried "Sweetheart Table −2", so Accept would have taken the couple off their own table.
  - Every unlocked seat came off, the couple's too, and the seater never fills a sweetheart table or seats the couple.
  - `arrangeKeeps` (`lib/seat-plan-scope.ts`) now keeps a locked table, the sweetheart table and the couple wherever they sit, like a locked seat.
  - It holds on every auto-arrange path: the preview, Accept (its plan is the preview's), the older direct path and Lock and fill.
  - The preview counts everyone the plan seats, the couple included (35 of 35).
- **N10 · the guest card's seat map names only booked suppliers.** It named two suppliers the couple was still considering, and Alon Films (booked, with no booth) appeared nowhere.
  - `fetchBooths` attaches a booth's supplier only when `isBookedStatus` (`lib/booked-status.ts`) says they are booked.
  - That one reader serves the editor, the guest's own seat page, the 3D venue and the export.
  - The card lists every booked supplier by name, through the booth picker's booked read. A booked supplier with no booth is listed too, and a refused read says so.
- **Lab:** `&couple=1` (with `&check=1&arrange=1`) adds a Sweetheart Table with the couple and runs the real preview builder on the sample.
- **Guards:** `lib/auto-arrange-never-moves-the-couple.test.ts` and `lib/the-seat-map-names-only-booked-suppliers.test.ts`, each red on main's code.

SPEC IMPACT: None.
