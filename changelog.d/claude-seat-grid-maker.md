## 2026-12-15 · feat(seat plan): the room grid — every seat a name cell around its table

The owner's own seat sheet, built into the plan (Event Dashboard › Guests › Plan › **Grid**, beside 2D and 3D). Every table is a coloured block with its name; every chair is a name cell around it, where the table stands in the room. A serpentine is a long bar with a column of names each side.

- **One chair order.** Cell numbers come from `lib/seat-plan-engine/chair-order.ts`, so seat N is the same chair in the grid, 2D, 3D and the table sheet. The model is pure: `lib/seat-plan-engine/seat-grid.ts`.
- **Chair count draws the ring.** A round shows the chairs it has (10, 11 or 12). A 12 capped at 10 shows 10 cells and no black cell. A spare place is left blank. Nothing is stored; no migration.
- **Full table.** A full table's block says it is full. It offers "Add a chair" only below the most its shape takes (a round: 12), through the plan's own chair counter. There is no 13th.
- **The bar.** Tap a name: a dark bar at the foot says "Moving … (Table, seat n). Tap an open seat, or a taken seat to swap." with Open Card · Unseat · Cancel. Open Card opens the shipped guest card. After a change the bar says what it did, with Undo.
- **Empty cell.** Tap it to pick a guest with no seat (with search), or add a new guest (`quickAddGuest`, the Guests list's own add).
- **Drag.** A name drags onto another cell by mouse or held finger. It reuses the table sheet's drag (`useSheetRowDrag`, now also `useNameDrag`).
- **Toolbar.** 2D (back) · Undo · Find a guest · zoom − / Fit / + · Not seated count and list · "?" for the three how-to tips (shown once per device).
- **Same seams.** Every change is the plan's `dropSeat` through `planSeatAct`: the edit lock is taken first, a refusal is said by `sayRefused`, and changes wait for Done like every other seat change. Undo puts the waiting list back one step.
- **Unchanged:** 2D, 3D, the table sheet, server actions. No new server action. No migration. No email.
- **Guards:** `lib/seat-plan-engine/the-room-grid-reads-the-one-chair-order.test.ts`, `lib/the-room-grid-is-the-seat-maker.test.ts`.
- **Not verified here:** a real add-guest write, a real second editor holding the lock, a real iPhone long-press. Pinch zoom is not built (buttons only).

SPEC IMPACT: Adds a third look, Grid, to the couple's seat plan (Guests › Plan). No data model change. Round tables: 10–12 chairs, 12 the most (owner, 15 Dec 2026).
