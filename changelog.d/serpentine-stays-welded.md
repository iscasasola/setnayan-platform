## 2026-12-11 · fix(seat plan): a serpentine stays joined when the room changes size

The owner sent a phone picture of a 4-piece serpentine whose pieces no longer met: *"the seat still keeps disconnecting on the serpentine and it still doesn't accurately adjust to the space"*.

- **Why it happened.**
  - A table's spot is saved as a percent of the room. A serpentine piece is its real size in metres.
  - So when the room's walls moved (a wall dragged, a size typed in the room panel, or a venue's hall laid on the floor), every piece's centre stretched with the room but the pieces did not.
  - Every joint opened by a different amount: 0.15 m to 1.08 m in the new test. The chairs ride their own piece, so they ended up in the gaps.
  - The fix-up that runs when the plan opens (`relayJoinedSets`) found the chain by where its ends touch. A stretch breaks exactly that, so it gave up and left the set apart.
- **The fix.**
  - A room change never changes a piece's turn. The chain is now read from the turns (`serpentineChainFromTurns` in `lib/seat-plan-engine/sets.ts`) and laid again off its first piece, which keeps its spot. A piece is never turned.
  - In a room with real walls, a serpentine that is laid again and would then pass a wall slides back inside, whole.
  - A serpentine that is already whole is never moved. Pieces whose turns make no chain are left alone, and the editor's "Join them" still offers to fix them.
- **Where it applies.**
  - The 2D editor reads the set as it is drawn (unsaved moves and turns included), in the room as it is now, every time the room's size changes. Pieces it joins again are marked unsaved, like a drag, so Save writes them.
  - The print (`lib/seating-pdf.ts`) and the 3D room (`seating-room.tsx`) draw the same joined spots, even before anyone saves.
- **Guard:** `lib/seat-plan-engine/a-serpentine-stays-welded-when-the-room-changes.test.ts`. It fails on `main` (5 of 6) and passes now. It covers 4 room sizes, Curve and S, turned and flipped sets, chairs on one side and on both, chairs on their own curved edge and evenly spaced, the walls, and the free board.
- **Lab:** `/dev/guests-lab?…&joins=1&savedin=20x30` shows a serpentine saved in a 20 × 30 m room and opened after the room became 24 × 18 m.

SPEC IMPACT: None. This restores the locked behaviour (a serpentine is one table whose pieces meet end to end, DECISION_LOG 2026-12-02 ruling 5). It decides nothing new.
