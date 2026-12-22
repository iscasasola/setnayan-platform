## 2026-12-22 · fix(makers): the Jewellery Maker's bottom bar fits a phone

- **The bar's title is at most two lines.** It carries the design's whole name ("Bridal tiara · white gold, polished") in the Cake Maker's 20 px total size, so on a 390 px phone it ran to three lines and the bar took about a fifth of the screen. The jewellery bar's title is now 17 px and clamps at two lines; the full name is still under the preview and in Check.

Guard: `lib/the-jewellery-stage-keeps-its-chips-small.test.ts` (the bar).

SPEC IMPACT: None — layout.
