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

SPEC IMPACT: None. This builds the approved drawing on the table type the owner approved on 2 Dec.
