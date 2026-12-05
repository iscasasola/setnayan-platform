# Seat plan · Room step · six venue parts — screenshots

Drawing: corpus `prototypes/seat_plan_venue_parts_2026-12-05/index.html` (owner-approved 5 Dec 2026).
Sample: a Cale-Ice-like room — hall 54 × 18 m, Foyer 54 × 8 m under its front wall — in the dev lab
`/dev/guests-lab?part=screen&gview=seats&cale=after&parts=now|proposed` (sample data, no database).

| File | What it shows |
|---|---|
| 1-now-390 · 3-now-desktop | **Now**: a plan saved before the parts (Entrance with a 4 m Walk-through, Service door, flat dance floor), opened on this build — it draws where it always did. |
| 2-proposed-390 · 4-proposed-desktop | **Proposed**: Quezon 3 · 2 · 1 sections (dashed = open, solid = closed), four doors (hall Main, Foyer Main ×2, Service), the tunnel on the hall's Main door, four standing tables in the Foyer, a round dance floor raised 0.3 m, the truss overhead. |
| 5-proposed-390-add-list | The Add list's new rows: Standing table, Tunnel, Truss · ceiling design, Door, Section divider. |
| 6-proposed-390-door-dock | A door's steps on a phone: Main/Service, wall, along, width, Remove, Done. |
| 13-print-a3-now · 14-print-a3-proposed | The A3 print (PR C), from `buildSeatingPdf` on the same sample. **Now** prints its Entrance/Walk-through and Service door as before; **Proposed** prints the section names over the hall, each divider, MAIN/SERVICE doors on their walls, the TUNNEL, the standing tables as small circles, the round DANCE FLOOR · RAISED 0.3 M, and the TRUSS · OVERHEAD as an outline only (what stands under it still prints). |
| 7–12 desktop docks | Tunnel (Width, Length, in the Foyer / in the hall), divider (open/closed, move), truss (size, stylist line), dance floor (Rectangle/Round, Across, Flat/Raised, height), standing table, door. |

The seat plan is not a dark-ready route (`DARK_READY`), so it renders light only: no dark shots.
The tables in the sample sit where the cale lab puts them; some overlap the new parts (the sample's own layout).
