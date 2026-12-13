## 2026-12-08 · fix(seat plan): the tunnel moves and snaps to a door; every part can be picked; the part's bar leaves the plan free

The owner, 8 Dec 2026, about the seat-plan editor's Room step: *"the tunnel doesn't move it needs to snap to doors. or free move to a space"*, then *"the location of the tunnel is correct. the control to move it is wrong"* (outside only). The controller added two faults from the same walk: parts that could not be picked, and a part's edit sheet that covered the plan.

- **The tunnel drags.**
  - Near a free Main door (within `TUNNEL_SNAP_M`, 1 m, half a standard door), it snaps on and stands outside as tunnels always have: its own side and its size are kept.
  - Released anywhere else, it stands free where it was dropped, inside one room and at its size.
  - A step through a wall, onto another tunnel or onto a floor piece is refused, with the reason said.
  - The drop asks to confirm, and Undo is kept.
  - The rule lives in `tunnelDragTo` (`lib/seat-plan-engine/tunnels-stand-apart.ts`).
- **One reader of where a tunnel stands:** `tunnelPlaceOf` (`venue-parts.ts`). These all read it:
  - the 2D layer
  - Auto arrange's no-table zones
  - the overlap rule
  - the 3D
  - the A3 print
  - the supplier's plan
  - the hall copy
- **Stored in the same JSONB, no migration.** A tunnel on a door is stored exactly as before, so old rows load unchanged. A free one stores `door_id: null` plus its place (`x`, `y`, `along`).
- **Every part can be picked.**
  - A table's press is 44 px at the least at every zoom (it was 12 px on a 375 phone). The Stage and the Foyer's label are 44 px too.
  - Every press on the plan carries `data-pick`. A second tap on the same spot picks the next part under the first (`lib/seat-plan-engine/pick-under.ts`), so a standing table under a door's press, the dance floor under the truss, or a divider under a table is reached.
- **The part's bar never blocks the plan.**
  - From `lg` up, it stands at the top of the place list beside the plan.
  - On a phone it opens as a 56 px peek (name, Edit, Done) and grows only on Edit.
  - It takes no press for 400 ms after a pick, so the tap that picked a part no longer opens the wall menu that rose under the finger.
- **New guards:**
  - `lib/seat-plan-engine/a-tunnel-moves.test.ts`
  - `lib/seat-plan-engine/every-part-can-be-picked.test.ts`

  Each sabotage was seen red.
- **Review fix (9 Dec):** while a guest or a group is being seated, or a link or a swap waits for its second table, a tap means the table pressed. Before, a second tap on the same spot could pick the part under the table instead, and the guest was silently not seated (the standalone seat plan and Spaces, where there are no steps).

SPEC IMPACT: None. It builds the owner's 8 Dec 2026 rulings as relayed by the controller (outside only, no Halfway or Inside). A free tunnel is a new optional place on the existing `event_floor_plan.tunnels` row, with no schema change.
