## 2026-12-19 · fix(seating): the edit row says "2D" beside Grid, so the 2D / Grid switch never looks gone

Owner, 17 Dec 2026, editing the seat plan: *"why is the 2d drop down is gone when I press 2D"*.

The plan opens on the Grid, and a touch there starts editing. The Grid's "‹ 2D" then lands on the 2D plan in Edit,
where the view's 2D · 3D · Grid picker steps away and the edit row stands in its place. That row read
Room · Tables · Grid — no "2D" anywhere — so the switch looked gone.

- Beside Grid, the edit row's Tables choice now wears the picker's own word: **Room · 2D · Grid** on a phone,
  **Room · 2D Tables · Grid** from `sm` up, and "2D Tables" to a screen reader (`SEAT_EDIT_2D_LABEL`). After "‹ 2D"
  the owner sees 2D picked with Grid beside it, in the same row, with Done.
- On a phone the row is narrower than before ("2D" is shorter than "Tables"), so the changes chip and Done keep
  their room at 360–390 px (measured in a headless browser on the shipped CSS).
- 3D is still the view's alone: 3D never edits (27 Nov R8), so Edit does not offer it. Tap Done, then 3D.
- A plan with no grid (the venue's) keeps plain "Tables". The edit lock is untouched: the row only names a choice.
- Tests: new `lib/the-edit-row-says-2d-beside-grid.test.ts`; `lib/the-room-grid-opens-from-edit.test.ts` re-aimed
  to the new words.

SPEC IMPACT: None (a label in the shipped edit row; no new decision).
