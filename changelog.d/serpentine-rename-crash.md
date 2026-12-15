## 2026-12-14 · fix(seat plan): a table's sheet fails alone — a throw while naming a table no longer takes the plan down

Owner, 14 Dec 2026, in the Mac app: "when editing tables the app crashed … i was renaming the serpentine table"
(Plan, Edit held, Tables step). Not reproduced: the shipped guests-lab seat plan, with a 20-seat serpentine of
several pieces and group-based auto names, was driven in Chromium and WebKit through ten renames (Enter, tap the
sheet, tap the plan, Tab, empty, a name another table shows, retyping, after Turn and a seat change, and a slow save).
None of them threw. Every rename already goes through `renameTable` → `runGated`, so a refused save cannot throw
into the page.

So nothing a table's sheet draws can reach the page's crash card any more. The tap menu's More (where a serpentine
is named) and the Name sheet are drawn inside `TableSheetBoundary`. A throw there shows one line ("This table's
settings couldn't show…") with Close. The plan stays, with its changes still waiting for Done, and the throw is
recorded (`reportCrash`, boundary "table-sheet"). Held by
`seating/_components/a-table-sheet-fails-alone.test.ts`.

SPEC IMPACT: None
