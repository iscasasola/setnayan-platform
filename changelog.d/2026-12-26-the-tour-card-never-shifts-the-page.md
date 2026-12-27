## 2026-12-26 · fix(tour): the tour card waits for its scroll and never shifts the page

`/pricing` measured a cumulative layout shift of 0.39 to 0.55 on the live site (Lighthouse, mobile), against the 0.12 limit. The prices never moved. What moved was the first-visit tour's card: placed by `top`, it was re-placed on every frame of the scroll that brings its target into view, then jumped 516 px across its ring when the scroll ended.

- **The card comes once the scroll has stopped** (`settleStep`, `lib/spotlight-geometry.ts`). The ring still follows its target the whole way. The hand now points at where the target ends up, not where it was mid-scroll.
- **The card is placed by `transform`**, as the ring and the hand already were, so following its target is never a layout shift. Its pop looks the same.
- Every spotlight tour has this, not only the one on `/pricing`. No words, prices or steps changed.
- **Guards:** `lib/the-tour-card-never-shifts-the-page.test.ts`, and a motion-on walk in `tests/e2e/the-spotlight-ring-wraps-its-target.spec.ts` (it only ran with reduced motion before).

SPEC IMPACT: None.
