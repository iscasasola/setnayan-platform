## 2026-12-03 · seat plan in three steps: Room (every part has a size, a part never covers a table, Buffet)

PR B of four (shell · Room · Tables · People). The drawing is specs `prototypes/seat_plan_simple_2026-12-02`. It reads and writes the size columns of migration `20271374645024` (#8686, live). The owner's GO on 2 Dec was "Yes, both".

- **Every part has a size.** Select a booth, sign, speakers, entrance or service door and its dock shows **W** and **L** (doors: W only) as the house Counter, ½ m a press, held to 0.5–60 m (the DB CHECK).
  - With no size stored, a part keeps the size the plan already drew (`lib/seat-plan-part-size.ts`, tested).
  - Saves send a size only when this screen changed it, so an older page never wipes one (`seatPlanSettingsFrom`, `sizeFieldsOf`).
  - The printed plan draws the stored sizes.
- **A part never covers a table.**
  - Growing a part over a table is refused and names the table ("That size would cover Table 4…").
  - Dropping a booth, or a sized sign or speakers, onto a table goes back with the reason. This uses the stage's oracle, `zoneDropViolation`.
  - Sized parts are obstacles for tables too (`zonesFor`).
  - A part against a wall slides inward as it grows, so its footprint never leaves the room. A part bigger than the room is refused (`keepPartInRoom`, tested).
  - In Guests the refusal is a failure toast, never a ✓ (`refusedNotice`).
- **The 2D plan draws each sized part's footprint** (dashed, in metres) under its marker.
- **Buffet** in the Room menu: a custom booth labelled "Buffet" (controller ruling, no migration). Its spot on the floor says "Buffet": a custom booth is called by its own label (`supplierSpots`).

- **The Guests › Seats top row stays one line at 390 px while editing** (controller ruling, 3 Dec). While the plan is edited the row holds Guests|Seats · the save chip · Done · the seat-plan ⚙. Share, the Guests ⓘ and the Guests ⚙ step aside, and Done brings them back (the lens's `SeatsChannel.editing`; guard `lib/seat-plan-row-one-line.test.ts`).
- **A booked supplier's booth in the Room step while editing:** a tap selects it, so it can be sized and moved, and its card is one press away (**Supplier** in its sheet). Outside editing a tap still opens the card.

SPEC IMPACT: None. This builds the approved drawing on the columns the owner approved on 2 Dec.
