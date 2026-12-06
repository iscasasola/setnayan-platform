## 2026-12-06 · feat(seat plan): a serpentine flips

Owner, verbatim (via the controller): *"serpentine can flip its orientation since it has a curve and we can choose to flip it."*

- **Flip** sits in the serpentine's own row of the table dock, beside Curve / S-curve and Chairs. It mirrors the whole set across the line through its two ends, so the ends stay where they are and the curve bulges the other way: a Curve opens to the other side, and an S-curve becomes its mirror. A single piece flips in place across its own two tips. Chairs go with their pieces.
- `serpentineFlipPoses` in `lib/seat-plan-engine/sets.ts` is pure: each piece's centre is reflected and its axis is reflected (`rot' = 2θ − rot + 180`). The editor writes every piece in one batch through the one pose write (`commitWeld`), after the same fit check a Curve / S-curve change asks. Flipping again is its Undo.
- 🔒 `lib/seat-plan-engine/a-serpentine-flips.test.ts` checks that every piece is the exact mirror of itself, the ends stay, the bend stays, and two flips give back the set as it was. `a-serpentine-flips-from-its-row.test.ts` checks the dock.

Not built: putting the chairs on the INSIDE of the curve (One side is always the outside today). That is a different change, if wanted.

SPEC IMPACT: None.
