## 2026-12-06 · feat(seat plan): every boxed room part shows its size on the floor

Owner, verbatim: *"room boxed elements can have measurements"* (a screenshot of the stage and the dashed booth boxes).

- The **stage** shows its width × length under its word, and the **dance floor** shows it too ("6 m across" when the floor is round). The **cocktail area** shows its size on its label, and the **truss** beside its word. Each shows only when the box has room for the line.
- A **booth, sign or speakers** footprint shows its size just under its dashed box, so the name chip centred on it never covers it. A door's strip is part of the wall, so it shows no size there.
- All of these, and every part row, use the same wording through `boxSizeWords` / `metresWord` in `lib/seat-plan-part-size.ts`: metres to the nearest 10 cm, with no trailing ".0". A free board (no room size) has no metres, so it shows no size.
- 🔒 `room-parts-show-their-size.test.ts` + `seat-plan-part-size.test.ts`.

SPEC IMPACT: None — a label on parts that already had sizes.
