## 2026-12-08 · fix(pop-ups): Show & sort is simpler: one explanation per row, groups told by space (PR 1 of 4)

The owner, 8 Dec, on the guest list's Show & sort sheet: "this pop up is not simplified?", then "start with this one. then the rest for users, event dashboard and supplier dashboard". The controller's look rules, fixed once in the shared pieces:

- **One explanation per row in a pop-up.** `form-row.tsx` gains `FormRowsInSheet` (and `useRowLine`). Inside it, a row with an ⓘ draws only its name and the ⓘ. A row with no ⓘ keeps its grey line. Full pages are unchanged. `ShowSortSheet` turns this on for its rows.
- **No letter-spaced capital headings.** In a sheet with 3 groups or fewer, `ShowSortTopic` is a 24 px gap, and its name is kept for screen readers. With 4 or more groups it is a small normal-case heading (`SHOW_SORT_HEADS_FROM`). The frame counts its own groups.
- **A row that can't be used isn't shown.** The guests' "Per-guest suppliers · None yet" row is gone until a supplier is priced per guest. A refused read is still shown, greyed, as "Couldn't load your suppliers".
- The footer (Clear all · Show N), the drag handle and the sheet's title row are unchanged. No control, action or route changed.
- The other Show & sort sheets come along through the frame: they lose the tracked caps, and their rows have no ⓘ, so they keep their lines.
- Guards: new `app/_components/a-row-in-a-pop-up-explains-once.test.ts` (rules 1–3, rendered). Updated `the-filter-sheet-only-filters.test.ts` and `lib/the-pax-row-greys-never-hides.test.ts` (the sheet part only; the guest card still greys).

SPEC IMPACT: the owner's 13 Nov ruling "do not hide it, just grey it out" no longer applies to the Show & sort sheet. It is replaced there by the 8 Dec simpler-pop-ups rule 3 (the controller's call). The guest card keeps its greyed row. The controller should record a DECISION_LOG row.
