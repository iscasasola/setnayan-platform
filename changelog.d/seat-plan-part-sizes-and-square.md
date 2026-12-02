## 2026-12-02 · [migration] seat plan: every room part gets a size, and a table can be Square

The owner gave his GO on 2 Dec ("Yes, both", relayed by the controller). The approved drawing (`prototypes/seat_plan_simple_2026-12-02`) sizes every part of the room with a corner dot or W/L ± ½ m. Its table styles include Square.

- **One migration:** `20271374645024_seat_plan_part_sizes_and_square_table.sql`.
  - `public.table_type` gains `'square'`: chairs on four sides, 4–12 seats, held by the editor's catalogue. The existing `capacity` CHECK still holds.
  - Sizes in metres, following the `cocktail_width_m` pattern. NULL means the shipped default footprint, so no row changes.
    - `event_floor_booths.width_m` and `length_m`
    - `event_floor_signs.width_m` and `length_m`
    - `event_floor_plan.speakers_width_m` and `speakers_length_m`
    - `event_floor_plan.entrance_width_m` and `service_entrance_width_m`
  - CHECK: each size is NULL or between 0.5 m and 60 m.
- **No new table, function or policy.** The existing row policies cover the new columns. The exposure baseline was regenerated: the 8 new columns carry exactly their siblings' grants.
- **Readers and writers** come with the seat plan's Room and Tables builds (PRs B and C), after the pipeline applies this.
- **New guard:** `tests/db/every-room-part-has-a-size.db.test.ts`. It checks that Square inserts, that a size is optional, that a size outside 0.5–60 m is refused, and that the migration can be run again.

SPEC IMPACT: The owner's 2 Dec "Yes, both" widens the locked couple table catalogue by one type (Square) and sizes every room part. The DECISION_LOG row belongs to the controller, who relayed the ruling.
