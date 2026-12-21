## 2026-12-21 · fix(seating): the plan on a phone — one count's words, nothing showing through, the Grid clear of the picker, a wide room opens readable

From the owner's own walkthrough of the Cale-Ice plan at 375 × 812, live:

- **"12 not seated" and "11 not seated" on one screen.** The line under the plan counts everyone not declined with no
  table (`countStillToSeat`); the door at the plan's corner counts what it opens, Guests' "No seat yet" (coming, no
  table). Both were worded "not seated". The door now names its set: **"11 coming, no seat ›"** (`notSeatedWords`).
- **The "That's a wrap" card read under the plan's status line**, and the 2D zoom buttons sat on its "Who came" link.
  The full-screen plan surface (`.fullSurface`) is lifted over the top of the page and was see-through; it now wears
  the page's own paper (`--gs-paper`), so it looks the same and nothing behind it shows.
- **The 2D · 3D · Grid picker covered the Grid's first table** (seats 1–2). When the picker floats over the Grid
  (`lookPicker`) the room starts under its band (`PICKER_CLEAR`); Fit counts the band, and a pinch keeps the point
  under the fingers with the taller top (`gridPinch` takes the left and top margins apart).
- **2D opened as a thin strip** — a 43 × 15 m ballroom fitted across 375 px, every table about a quarter of readable.
  `openRoom` now never opens so far out that a table draws under half its readable tap (`READABLE_AT_OPEN`), while
  always keeping at least half the room's width in view (`OPEN_WIDTH_SHARE`), centred on the stage. A room that reads at
  its width (the drawing's 20 × 30 hall, the 24 × 18 joins hall) opens exactly as before.

Tests: `seating/_components/the-plan-chrome-stays-clear-on-a-phone.test.ts` (new), `the-plan-opens-readable.test.ts`
(9, new), `the-plan-opens-to-look.test.ts` (5). Each new guard sabotaged red.

SPEC IMPACT: `DECISION_LOG.md` — a 2026-12-21 row refining ruling (8) of 2026-12-02 ("opens readable near the stage"):
the 4 Dec "always the room's whole width" opening yields for a room too wide to read, down to half its width.
