## 2026-12-27 · fix(taxonomy): "Bridal Spa" becomes "Spa & Wellness"

The category `wellness_fitness` was named "Bridal Spa" (T1, 20271349668764), but its scope also reaches debuts and anniversaries, so a debut's Find a supplier listed "Bridal Spa". A migration (20271410361071) now names it **"Spa & Wellness"**, and the code fallback label (`lib/taxonomy.ts`) follows.

Its id, scope, services and filed suppliers don't move. The five services under it keep their own names, which can be edited in Admin › Categories.

SPEC IMPACT: TAXONOMY_PH_FULL_2026-11-07.md names this category "Bridal Spa". The owner renamed it to "Spa & Wellness" on 2026-12-27; the approved-tree DB test now carries the new name with a note.
