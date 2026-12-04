## 2026-12-03 · seat plan in three steps: Tables, slice 1 (the Square table)

PR C of four (shell · Room · Tables · People). The drawing is specs `prototypes/seat_plan_simple_2026-12-02`. It uses the `square` table type added by migration `20271374645024` (live). No new migration.

- **A Square table.** It seats 4–12 with chairs spread on all four sides; extra chairs go to the top, then the bottom, then the sides (`squareSideCounts`, `lib/seat-plan-engine/geometry.ts`).
  - It is drawn the same way in 2D, in the 3D room (`lib/seating-3d.ts`), in print, in the guest's wayfinding map, in the story room and in the post-event scene.
  - The style picker lists the drawing's families: Round · Square · Long · Head table · Sweetheart · Serpentine.
- **A Square's −/+ changes its seat count** (`lib/seat-plan-square.ts`, tested). The chairs re-spread, so a square never shows a gap.
  - Going smaller moves a guest whose chair goes away to a chair that stays. Nobody is dropped silently.
  - − greys out when every seat is taken. A locked guest is never moved: the save is refused and the editor says so.
  - The save is `updateTableType` with a `capacity` (folded in, no new server action). The number moves at the press, and a failed save puts it back.
  - A new Square can be made with 4–12 seats (`maxSeatsOfType`).
- The guests lab's "Choir" table is a Square.

### Slice 2 (the drawing's style, chairs and turn)

- **Style as pictures.** A picked table's bar reads its style word (Round, Square, Long, Head table, Sweetheart, Serpentine). It opens a sheet of six pictures, each table drawn with its chairs, plus its seat count (`ShapePicker`, `TablePicture`).
  - The 13 stored types sit inside the families. A row of seat counts picks between them (Round 8 · 10 · 12).
  - The same pictures show in the desktop dock's style panel and the Add box.
- **Chairs as the drawing draws them.** Each chair is a 0.42 × 0.38 m seat with its back on the side away from the table. A taken chair is filled in the guest's colour (`ChairMark`).
  - The size lives once in the engine (`CHAIR_M`, `lib/seat-plan-engine/geometry.ts`), the same 0.42 m chair the 3D room uses. `chairBackDeg` says which way each chair faces, for every table type and both sides of a serpentine.
  - A table top shows the cloth's faint inset line.
- **Turn.** In the Tables step a line and a dot stand above the picked table, on a phone too. Dragging the dot turns the table in 15° steps, and the bar's **Turn** turns it 45°. A turn with no room is refused with the reason, as before.
  - Rotate and the dot now save through one write (`commitRotation`).
- **Undo** takes back a turn (one table or a joined set) and a style change that kept everyone seated.
- **Tables never land overlapping.** A single table dropped too close to another table or a room part slides to the nearest free spot that keeps the walkway, if one is within 1.5 m (`SLIDE_MAX_M`). The same drop check confirms the new spot, and a line says it slid.
  - Further than 1.5 m, the drop is refused with the reason, as before. A joined set moves as one and keeps the refusal.
  - A Square's + does the same: it slides close by, or says "No room for a bigger table here. Move it to open space first." and saves nothing.
  - Held by `lib/a-table-slides-or-is-refused.test.ts`.
- **Still to come (the next PR on this line):** connected sets sharing up to 20 seats evenly, and the serpentine drawn as one growing table.

SPEC IMPACT: None. This builds the approved 2 Dec drawing (`prototypes/seat_plan_simple_2026-12-02`) on the table type the owner approved on 2 Dec. No migration.
