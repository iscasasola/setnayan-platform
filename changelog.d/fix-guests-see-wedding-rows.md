## 2026-12-27 · fix(event-hub): "What guests see" draws no wedding rows for other types

"What guests see" (the Maker's eye sheet and Home's "Parts of the page") drew two wedding rows on a debut, birthday, christening, wake and every other type without them:
- **Love Story:** dashes on every stage, with "Not part of this kind of event."
- **Reveal:** the Save-the-Date opening, which never plays without the film.

The type's wedding-only parts (`resolveWeddingOnlyParts`) already kept both off the guest page. `buildGuestsSeeTable` now leaves out a row the type can never show. A wedding, and any caller that passes no answers, keeps every row.

SPEC IMPACT: None.
