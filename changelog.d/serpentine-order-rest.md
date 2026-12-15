## 2026-12-15 · fix(seating): the 3D room, the chair editor, the seat bar and the blank sheet read the one chair order

Follow-up to #9090 (a joined table's chairs numbered 1 … N in walking order, `lib/seat-plan-engine/chair-order.ts`). Four places it left on a piece's own chair order now read the same walk:

- **The 3D room's "+1 reserved" chair.** The lit ghost chair kept beside a guest with a +1 was the guest's chair index ± 1 on their own piece. On a serpentine that can be a chair on the far arc, or nothing when the piece ends. It is now the next free chair along the table (`roomUnitWalks` → `nearestFreeAlong`), on the next piece when the guest's piece ends. A table on its own keeps its old rule.
- **The chair editor.** "Delete seat n", "Restore seat n", "Empty seat n", the waiting-list line "Chair n taken away / back" and the status line "Chair n removed" named the chair's index on its piece. On a joined table they now say the number the open table says (`chairNumberOf`). A chair that was taken away says the number it gets back. A single table keeps its own numbers.
- **Seating a party from the seat bar** (`roomIn`). The bar picked the piece with the most free chairs and filled it in that piece's own order. It now takes the unit's free chairs in walking order: the first run of chairs side by side (`partyChairs`), across pieces, as one change (`queuePartyAt`). The bar's free count and the table picker's "n free" count the whole unit.
- **The blank seating sheet** (`sheet=blank`). Page 1's room marks each serpentine's ends with a small "1" and its last number, beside the end chairs, read with the same reader as the box's lines. The route now passes the room to `seatPlanPrintModel`. Before, the sheet's lines for a serpentine came in stored piece order, not end to end.
- **Guard:** `lib/seat-plan-engine/the-rest-of-the-plan-reads-the-walk.test.ts`.

SPEC IMPACT: Seat plan, chair numbering. The 3D room, the chair editor, the seat bar's party seating and the blank seating sheet follow the walking order from #9090. No stored data changes. A round table's numbers are unchanged.
