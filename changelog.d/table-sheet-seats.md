## 2026-12-15 · feat(seat plan): the open table's rows show their seat, and a name drags onto another seat

Owner, on the table sheet "VIP 1 · 1 of 20 seated": *"we can select a seat and it will show which seat is that. we should also be able to drag names to move to a seat or swap a seat."*

- **Pick a seat.** A row's number, face and name are one button. Tap it (or Tab to it and press Enter): the row is lit, the Guests' map marks that chair with its number, and the plan behind rings the same chair. Tap it again to let go. Seat n is the ONE chair order's n (`lib/seat-plan-engine/chair-order.ts`), so a serpentine's 1 to 20 walk its run. The map marks the chair's true side of its table, pushed out of the table's sign.
- **Drag a name.** A mouse presses a seated name and moves. A finger holds it still first (the Seats › List hold), and a finger that moves first scrolls the sheet as before. The row under it is lit and says "Move here" (empty) or "Swap" (seated). Let go: the plan's own drop (`dropSeat`), so it is one waiting change with its one line, a locked seat is refused in the refusal look, +1s come along, and in view it takes Edit first. The copy under the finger is THE ONE LIFT; near the sheet's edge the list scrolls by itself (`lib/drag-edge-scroll.ts`).
- **⇄ then a row.** ⇄ no longer closes the sheet. The guest's row says Moving, empty rows say "Move [name] here" and seated rows "Swap"; a tap there is the plan's own chair tap. A strip above the rows says who is moving, with Another table (the table picker) and Cancel. ⇄ again puts them down. Closing the sheet keeps them picked up for the plan, as before.
- **"Swap A with B?"** asked over the open table now stacks its Back entry (`Sheet`'s new `over`), so answering it leaves the table open.
- **New guard:** `apps/web/lib/the-table-sheet-shows-and-moves-a-seat.test.ts`.

SPEC IMPACT: None. It adds to the shipped open table (PR #9093) what the owner asked for; no new words on a guest surface, no server action, no migration.
