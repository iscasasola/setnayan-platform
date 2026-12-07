## 2026-12-05 · feat(seat plan): the six venue parts, C/3 — the 3D room, the guest's map and the A3 print

The parts the couple places in the Room step now show wherever the room is drawn ("the 3D view draws what 2D saves").

- **3D:** every 3D room (the couple's, the guest's walk, the find-your-seat room) draws each door as a frame on its wall, the tunnel at its size, standing tables at bar height with no chairs, and the truss hung over the tables.
  - A raised dance floor stands on a platform and a round one is a disc. A round booth stands on a round island.
  - Guests walk around standing tables and through the tunnel; the truss overhead never blocks them.
  - One pure reader (`lib/venue-parts-3d.ts`) turns the saved parts into the room.
- **The guest's map:** it shows the hall's sections and the truss frame.
- **The A3 print:** it prints sections, doors, the tunnel, standing tables and the truss overhead.
  - Round dance floors and booths print as circles, and a raised dance floor says its height.
- **No change for older plans:** a plan that never saved a venue part draws and prints exactly as before.
- **Never seats:** a guard holds standing tables out of every seat count, table card, sign and the caterer's sheet.

Stacked: A (migration and rules) → B (the 2D Room step) → C (this).

SPEC IMPACT: None. Builds the approved drawing (corpus DECISION_LOG 2026-12-05).
