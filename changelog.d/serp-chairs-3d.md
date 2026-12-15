## 2026-12-15 · fix(seat plan): the 3D room and the guests' preview put a serpentine's chairs where the 2D plan does

Follow-up to "a serpentine's chairs flow evenly along the whole curve, both sides". The 2D plan, the A3 print and the blank sheet already lay a joined serpentine's chairs along the whole curve (`serpentineUnitSeats`). The 3D room and the guests' plan preview still laid each piece's chairs on that piece alone, so in 3D a guest's chair stood somewhere the plan did not draw it.

- **3D room:** `withSerpentineUnitChairs` (`lib/seating-3d.ts`) reads the plan's own `serpentineUnitSeats` for every joined serpentine, from where its pieces stand, and turns each chair into the piece's 3D frame (plan px × `M_PER_PX`, plan y → world z, the back's heading as chair yaw).
  - All three rooms pass their tables through it: Guests › 3D room (`seating-lab-3d.tsx`, including the Carmina room), the plan3d scene (`plan3d-scene.tsx`), and the guests' `/[slug]/venue` (`guest-venue-3d.tsx`).
  - Every chair is drawn from `tableChairPlacements`. The guest's glowing chair, the "+1 reserved" ghost, the seated crowd, the walk-to-seat, the sit clip and the chair obstacles all read `worldSeatPose`. Each one now uses the plan's chair, facing the band.
- **Guests' preview (`lib/seat-plan-preview-svg.ts`):** this is Welcome's "your table" plan and the Prints & Tickets thumbnail.
  - A joined serpentine's chairs follow the whole curve.
  - The pieces are drawn welded, as one table. Before, they were drawn shrunk apart, with a gap at each joint. The serpentine is never drawn bigger than it stands in the room.
  - A serpentine saved apart is read welded (`relayJoinedSets`), as the print reads it.
  - A both-sides piece now draws its inside chair.
  - A plan with no joined serpentine draws byte-for-byte what it did.
- **Not changed:** stored data, seat numbers and every guest's chair (identity is still piece + `seat_number`).
- **Guard:** `lib/a-serpentine-chairs-match-in-every-room.test.ts` covers 1A (4 · 5 · 5 · 6) and 1B (5 · 5 · 5 · 5), both sides, plus 5 · 5 · 5 · 5 on one side. It fails on main.
- **Shots:** `build-sessions/2026-12-15-serp-chairs-3d/`.

SPEC IMPACT: None. Only where an existing joined serpentine's chairs are drawn in the 3D room and the guests' preview changes.
