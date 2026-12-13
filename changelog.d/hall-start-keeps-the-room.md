## 2026-12-07 · fix(seat plan): Start from this hall keeps what the couple drew, and brings the venue's stage

Owner, on "Start from this hall": *"the vendors could also prefill the seatplan so the guests can just fill up the
chairs"*. The card's own words promise "Stage, doors and 6 tables are already placed." Before this fix the stage never
came across, and the hall was written over whatever the couple had already drawn.

The card shows on any floor with no table yet. That includes the Room step, where couples draw doors, tunnels and the
foyer before they add a table. The write replaced the floor's door list with the hall's doors and left `tunnels` alone,
so these things happened:

- The couple's foyer doors (`room: 'second'`) were wiped.
- Every tunnel they drew pointed at a door that no longer existed, and the editor dropped it without saying so.
- A hall drawn with no size wrote a null room size over theirs.
- A hall drawn with no doors wiped all their doors.

Now the hall lands on the couple's floor. It reads that floor before the first write (`fetchFloorPlanMeasured`), and if
the floor cannot be read, it refuses and writes nothing.

- 🚪 **Foyer doors stay.** A door on the second room's walls belongs to the couple, not to the hall.
- 🚇 **A door the couple drew where the venue has one is that door.** It moves to the venue's spot and takes the venue's
  kind, and it keeps its id and its width (unless that width now runs into a corner or the next door). Its tunnel stays
  joined to it. An old Walk-through on the Entrance stays a tunnel on the venue's Main door at that spot.
- **The editor's own tunnel rule applies** (`venuePartsFrom`): a tunnel whose Main door is gone, or is now a Service
  door, goes with it. The Entrance columns follow the new list through `legacyDoorColumns`, so a removed walk-through
  leaves no ghost tunnel in the guest's 3D.
- 💬 **Nothing goes in silence.** Whatever of theirs the hall replaced is said in the floor note:
  "Grand Ballroom is in · 6 tables placed · the venue's doors replaced 1 door you drew · a tunnel you drew lost its Main
  door, so it was removed".
- 📐 **No null or empty value is written over theirs.** A hall with no size writes no size. A hall with no doors writes
  no door list, no tunnel list and no Entrance columns.
- 🎤 **The stage arrives.** The venue's built-in stage (`space_details.fixed`, read from its floor plan) stands against
  its wall, exactly where the venue's own floor-plan review drew it (`drawPlan`). A test checks this against that drawing.
  If the plan gave no size, the stage keeps the size of the couple's own stage in metres, long side along the wall.
  Those metres are measured against the couple's own room, not the hall's, so a 6 × 2 m stage drawn in a 20 × 15 m room
  stays 6 × 2 m in a 40 × 30 m hall (it would otherwise have doubled to 12 × 4 m). A hall with no built-in stage leaves
  the couple's stage where it is.
- 🍸 **A built-in bar arrives as a booth.** It is a Mobile Bar booth labelled "Built-in bar", at the size the plan read
  (otherwise a booth's own footprint, lying along the wall). It goes on the first free spot of its wall (middle, right,
  left), then of the hall's side walls. A spot is free only if it is clear of the stage (the venue's, or the couple's
  own when the hall has none), every hall doorway's keep-clear box (`doorFrontRect`, so a kitchen Service door too),
  every tunnel and every other bar. If no spot is free anywhere, the bar is left out and the floor note says "the
  venue's built-in bar could not be added". It never falls back onto the stage. A review found that it did: with a stage
  longer than about half its wall, the bar went back to the middle, on top of the stage; and the 20 % and 80 % spots
  are exactly where Spaces puts a door, so a Service door at back·right had the bar standing in the kitchen doorway.
  A second start never adds it twice, and it stays within the 12-booth cap.
- 🪧 **The card promises only what arrives.** It used to say "Stage, doors and 6 tables are already placed." for every
  hall, but only halls that went through Read a floor plan have a built-in stage, and a hall may have no doors. The
  page now passes whether the stage and the doors will arrive, and the card builds its sentence from that ("Doors and 6
  tables are already placed.").

Files: `lib/seat-plan-engine/hall-to-event.ts` (`hallFloorForEvent(hall, before)`, `hallToldWords`),
`lib/booked-hall.server.ts` (now reads `space_details` through `cleanDetails`), `seating/actions.ts`
(`startFromBookedHall`; still rides `createTable`, so there is no new server action), and the floor note in
`seating-editor.tsx`, and the card sentence (`hallPlacedWords` in `seat-floor-start.tsx`, fed by `seating/page.tsx`).
Guard: `lib/seat-plan-engine/a-hall-starts-the-floor.test.ts` (tests 5–12).

Not here: pillars (they need a part and a drawing first), and "Put the venue's layout back" for a floor that already
has tables.

SPEC IMPACT: None. This implements what the shipped floor-start card already promises ("Stage, doors and … tables are
already placed") and the 2026-11-20 ruling that the couple's plan uses the venue's own hall ("hall size, base layout,
tables, stage, entrance").
