## 2026-12-03 · fix(dark): event Home draws one glow, not two

After the shared top row took the K2 dark glow (#8692), event Home in dark showed two stacked glows: the bar's, and the name strip's own (its picture or paper cover wears the glow in dark, `today-website.css`). The dark standard names "the hero on Home" as the block that glows, so on event Home with a picture or paper cover the bar now keeps its plain frosted glass. A plain colour cover draws no glow, so there the bar keeps its own. Every screen has exactly one glow. Light is unchanged.

The guard `the-top-row-wears-the-dark-glow.test.ts` now also checks that the bar yields to exactly the cover kinds that glow on Home (read from `today-website.css`), so adding a glowing cover kind without the bar yielding turns it red. Mutation-checked: dropping `paper` from the bar's rule turns it red (4 pass · 1 fail). The Home lab gains `&ground=image|paper` to draw those covers.

SPEC IMPACT: None — applies DARK_MODE_STANDARD §3 ("only that block gets the glow") to event Home.
