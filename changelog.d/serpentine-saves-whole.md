## 2026-12-06 · fix(seat plan): a serpentine is saved whole, and the names card stands clear of it

Owner, on Cale-Ice: *"they do not link properly"* · *"why does it intersect with itself?"* · *"the black part intersects"*.

- Measured in production: Table 1's four pieces were saved with their spots turned 195° and their angles 210° — every
  piece 15° past where it stood, every joint open 0.6 m — and the next drop was refused for hitting itself.
- `serpentineIsWhole` (engine): every piece meets the next end to end. The set write (`persistGroupTransform`) checks it
  and never saves a broken serpentine: the set goes back to where it was saved and says so.
- The tapped table's names card stands over the whole set (each piece's turned height) and over the turn dot, or hangs
  under the set when there is no room above. It covered the other pieces and the dot.

SPEC IMPACT: None.
