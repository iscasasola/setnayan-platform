## 2026-12-06 · feat(seating): a dragged table turns itself to fit

Owner's request, verbatim: *"when a long,serpentine or any table is being drag, it should be able to auto rotate to fit in spaces so it will be easy for them to drag and drop them without necessarily rotating the table"*.

**Behaviour:**
- **When it turns.** A table, or a joined set, dragged where it does not fit at its own angle is drawn at the smallest turn that does fit: 15°, then 30°, and so on up to a half turn, trying each direction.
- **Turning back.** It returns to its own angle as soon as that angle fits again.
- **No flip-flop.** A turn already shown is kept while it still fits.
- **Joined sets.** A joined set, such as a serpentine wave or a run of long tables, turns as one around its own middle, and no piece goes past the wall.
- **Tables that never turn:** round tables (no turn changes them) and the sweetheart table (the couple face the guests). Alt still drags free and unturned.
- **The ring.** A turned table that fits no longer shows the red "does not fit" ring.
- **Kept drop.** A kept drop saves the angle and the spot together, in one write per table, through the existing `persistGroupTransform`. A reload before Save therefore never shows the table turned at its old spot.
- **Refused or cancelled drop.** Every angle returns to what it was before the drag.

**Files:**
- `lib/seat-plan-engine/turn-to-fit.ts` (`turnToFit`, `turnsToFit`, `turnSteps`) and its tests.
- `app/dashboard/[eventId]/seating/_components/seating-editor.tsx`: drag move, single table and joined set, plus the release.
- Guard: `a-dragged-table-turns-to-fit.test.ts`.

SPEC IMPACT: None. This is editor behaviour inside the existing seat-plan rules: the same placement check, the same 15° step as the rotate buttons, and no schema change.
