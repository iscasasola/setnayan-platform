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
| 13-print-a3-now · 14-print-a3-proposed | The A3 print (PR C), from `buildSeatingPdf` on the same sample. **Now** prints its Entrance/Walk-through and Service door as before; **Proposed** prints the section names over the hall, each divider, MAIN/SERVICE doors on their walls, the TUNNEL, the standing tables as small circles, the round DANCE FLOOR · RAISED 0.3 M, and the TRUSS as an outline only, named in its corner (what stands under it still prints). The tables are the same solver layout as the screen shots. |
| 7–12 desktop docks | Tunnel (a covered walk: walls, a rib a metre, its size along it; Width, Length, in the Foyer / in the hall), divider (open/closed, move), truss (size, stylist line), dance floor (Rectangle/Round, Across, Flat/Raised, height), standing table, door. |

The seat plan is not a dark-ready route (`DARK_READY`), so it renders light only: no dark shots.
The sample's tables are laid out in this room by the real solver (`solveAutoLayout`, the editor's own "Lay out tables"), so the shots show the parts' rule: the stage, the dance floor, the tunnel, the floor in front of each Main door and the standing tables stop a table; the truss does not (tables 1 and 3 stand under it); every table is inside the hall. The sample keeps only the tables the solver fits (15 Now, 16 Proposed): its row grid fits 19 of 25 round tens even in this hall with no part at all, a limit older than this change.
Every shot was checked for the plan's status line: each reads "editing", none "couldn't open for editing", no page error.
The Next.js dev badge "3 Issues" on every shot is the root layout's settings and menu reads (`platform_settings` twice, `nav_slot_override`) failing in the lab, which runs with no database. None comes from this change.
