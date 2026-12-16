## 2026-12-15 · fix(supplier shop): Business, Promote, Toolkit and Badges open full screen, like Settings, with the exit in the upper left

Owner, 15 Dec 2026: *"Toolkit going as a pop up. does not give the right interface for the toolkit. fix this"* · *"Business, Promote, Toolkit, Badges should be like settings with a full screen interface"* · *"with an exit on the upper left"*.

- **The four Shop tiles open the whole screen.** Since the supplier panels of 6 Dec (c431ed968a) they opened as a pop-up — half the screen on a phone, a 440 px drawer on a computer, ✕ at the upper right — while Plan and Settings beside them rose full screen. Their panels (and the Toolkit's shelf and widget pages) are `rise` now, the screen Settings rises in.
- **The exit is in the upper left.** ✕ ("Close") is the first thing in the head; for these four the head runs the screen's whole width, so it is the corner on a computer too, and its target is 44 × 44. ✕ goes back to Shop at the same scroll; an address loaded on its own lands on the Shop tab.
- **Inside the Toolkit, a page keeps its name and a way back.** A shelf or a widget's page names the head ("Widgets" over "Toolkit") and ‹ ("Back") stands where ✕ was, one page back. The phone's Back steps the same way — it used to close the whole Toolkit from a widget's page (the pushed entry lost the screen's history mark; `markEntryForOpenLayer`).
- ✕ after a step inside a panel steps back to the tab instead of leaving a dead history entry (`use-panel-doors.ts` remembers every address a press opened).
- Unchanged: each page on its own address is the whole page with its own ‹ and title; `?maker=` still opens its maker over Shop.
- Guards: `app/vendor-dashboard/shop/the-shop-tiles-open-full-screen.test.ts` (5 tests, 4 red on `main`) · `lib/a-step-inside-a-layer-keeps-it-open.test.ts`. Walk and before/after shots: `build-sessions/2026-12-15-toolkit-page/`.

SPEC IMPACT: DECISION_LOG — "Business · Promote · Toolkit · Badges open full screen like Settings, exit upper left" (owner 15 Dec 2026); supersedes the `sheet` frame the 6 Dec supplier panels gave these four.
