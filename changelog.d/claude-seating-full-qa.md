## 2026-12-16 · fix(seating): full QA fixes before the 18 Dec wedding

A full walk of seating at 390×844 touch and 1440×900 on a room shaped like the real one (22 rounds: VIP 1–6 and Table 1–16, about 220 seated). Five small defects fixed. Each has a guard test that was seen red first.

- **"VIP 1" and "Table 1" no longer share a short name.** Both shortened to "1", so the 2D plan drew "1A" and "1B" and the printed room and index showed two tables called "1". When two tables share a number, the worded one now takes its initials: V1–V6 beside 1–16. `planShortsApart` in `lib/plan-table-badges.ts`; the print side reads it through `unitPlanNames` (`lib/seat-plan-print.ts`, `lib/print-blank-seating.ts`, `lib/seating-pdf.ts`). Guard: `lib/vip-1-and-table-1-read-apart.test.ts`.
- **An open seat never adds a guest twice.** In the Grid, typing the full name of a guest who is already seated offered "Add … as a new guest", which made a second guest with the same name. The picker now says where that guest sits and offers no add. `gridGuestNamed` / `gridOnListWords` in `lib/seat-plan-engine/seat-grid.ts`. Guard: `lib/an-open-seat-never-adds-a-guest-twice.test.ts`.
- **Find your seat counts the chairs the table has.** A round of 12 with two chairs taken away said "10 of 12" and "2 seats still open" to a guest at a full table. It now counts chairs, not the shape's size. `chairsAtTable` in `lib/find-your-seat.ts`. Guard: `lib/a-guests-table-counts-the-chairs-it-has.test.ts`.
- **Edit always asks.** When a second editor saw "… is editing" and the first one tapped Done, pressing Edit did nothing until the 90-second line passed. Edit now asks for the plan each time it is pressed. `editPressAsks` in `use-seating-lock.ts`. Guard: `the-edit-button-always-asks.test.ts`.
- **A move is said with the first name.** A guest named with a title was said as "Mr. → Table 2" and "Swap Mr. with Ms.". The words now use the first name. `movedFirstName` in `lib/seat-move-assess.ts`. Guard: `lib/a-move-is-said-with-the-first-name.test.ts`.

No migration. No new server action. No email.

SPEC IMPACT: None. Bug fixes inside shipped seating behaviour.
