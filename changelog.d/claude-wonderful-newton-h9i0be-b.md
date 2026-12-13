## 2026-12-05 · feat(seat plan): the six venue parts, B/3 — the Room step draws and saves them

The couple's 2D Room step now places the parts from the approved drawing "Seat plan · Room step · six venue parts" (DECISION_LOG 2026-12-05). The Add list gains Door, Section divider, Standing table, Tunnel and Truss · ceiling design; each part is tapped to edit, dragged to move, and removed from the dock with Undo.

- **Doors:** many doors, Main or Service, on any wall of the hall or the second room, moved along the wall, with a width. The Entrance and Service door a plan already had are its first two doors.
- **Sections:** dividers drawn dashed when open and solid when closed. The sections are named in Room size.
- **Standing tables:** round, 0.8 m, no chairs, and never a seat.
- **Round shapes:** the dance floor and booths can be Round ("Across" in metres), and the dance floor can be Raised (0.1–1 m).
- **Tunnels:** a tunnel's Width and Length are set on a Main door, replacing the Door / Walk-through switch.
- **Truss:** drawn overhead and never blocking a table.

Auto arrange keeps tables off standing tables, tunnels and the space inside each Main door. Saves send only the parts this editor changed (the same two-host merge as the rest of the floor). Venue Spaces keeps its own Entrance and Service door for now.

Stacked: A (migration and rules) → B (this) → C (3D, the guest's map, the A3 print, screenshots).

SPEC IMPACT: None. Builds the approved drawing (corpus DECISION_LOG 2026-12-05).
