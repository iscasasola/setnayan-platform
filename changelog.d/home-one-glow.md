## 2026-12-03 · fix(dark): event Home and Memories draw one glow, not two

After the shared top row took the K2 dark glow (#8692), event Home in dark showed two stacked glows: the bar's, and the name strip's own (its picture or paper cover wears the glow in dark, `today-website.css`). The dark standard names "the hero on Home" as the block that glows, so on event Home with a picture or paper cover the bar now keeps its plain frosted glass. A plain colour cover draws no glow, so there the bar keeps its own. Memories had the same stack: its top block, the Papic card, wears the glow (`data-papic-top-glow`), so the bar keeps its glass there too. Every screen has exactly one glow. Light is unchanged.

The guard `the-top-row-wears-the-dark-glow.test.ts` now also checks that the bar yields to exactly the cover kinds that glow on Home (read from `today-website.css`), so adding a glowing cover kind without the bar yielding turns it red; and that the bar yields to the glowing Papic card (whose marker it checks is still there). Dropping the Memories yield turns it red (5 pass · 1 fail). Mutation-checked: dropping `paper` from the bar's rule turns it red (4 pass · 1 fail). The Home lab gains `&ground=image|paper` to draw those covers.

SPEC IMPACT: None — applies DARK_MODE_STANDARD §3 ("only that block gets the glow") to event Home and Memories.
