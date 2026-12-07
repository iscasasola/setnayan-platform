## 2026-12-07 · fix(seat plan): the A3 prints doors over what stands in front of them, and says each name once

Found by printing Cale-Ice's real plan on this branch, not a sample.

- **A door is never printed under a booth.** The three Service doors on Cale-Ice's back wall each have a booth pushed against them, and the sheet printed all three "SERVICE" words under those booths. Doors now print after everything that stands on the floor: a door is in the wall, so nothing in the room covers it.
- **A serpentine is named once.** A four-piece serpentine printed "3 + 3 + 3 + 3" on the plan, because each piece carries the same table name. It now prints "3". Two linked tables with their own numbers still print "1 + 2".
- **The room size is printed once.** The summary line read "42.93 × 14.7 m room · 42.93 × 14.7 m". It now reads "42.93 × 14.7 m room", as the editor already does. A named room size still gains its metres ("Grand room · 30 × 20 m").

SPEC IMPACT: None. The print draws what 2D saves, per the approved drawing `seat_plan_venue_parts_2026-12-05`.
