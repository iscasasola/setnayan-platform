## 2026-12-06 · feat(seat plan): a door takes a tunnel; with no door, a tunnel brings its own

Owner: *"on the door they can tap to link a tunnel or if there are no doors add a tunnel on an open space"*.

- A selected door's bar has **Add tunnel** (or **Tunnel ›** when it already has one): the tunnel leads to that door, on
  the side with the longest clear floor (up to 6 m). A Service door becomes a Main door — guests walk through it.
- Add › Tunnel with no free Main door no longer refuses: a new door stands on the hall's open wall where the floor in
  front is clearest, and the tunnel leads to it — one change, one Undo. (`freeDoorSpots`, engine.)

SPEC IMPACT: None.
