## 2026-12-08 · fix(pop-ups): Show & sort is simpler: one explanation per row, groups told by space (PR 1 of 4)

The owner, 8 Dec, on the guest list's Show & sort sheet: "this pop up is not simplified?", then "start with this one. then the rest for users, event dashboard and supplier dashboard". The controller's look rules, fixed once in the shared pieces:

- **One explanation per row in a pop-up.** `form-row.tsx` gains `FormRowsInSheet` (and `useRowLine`). Inside it, a row with an ⓘ draws only its name and the ⓘ. A row with no ⓘ keeps its grey line. Full pages are unchanged. `ShowSortSheet` turns this on for its rows.
- **No letter-spaced capital headings.** In a sheet with 3 groups or fewer, `ShowSortTopic` is a 24 px gap, and its name is kept for screen readers. With 4 or more groups it is a small normal-case heading (`SHOW_SORT_HEADS_FROM`). The frame counts its own groups.
- **The per-guest suppliers row stays greyed, never hidden.** The owner's verbatim 13 Nov ruling ("do not hide it. just grey it out until there is an available pax related booked supplier") outranks the look rule "a row that can't be used isn't shown". Show & sort keeps drawing "Per-guest suppliers · None yet", greyed and unpressable, until a supplier is priced per guest. A refused read still says "Couldn't load your suppliers".
- The footer (Clear all · Show N), the drag handle and the sheet's title row are unchanged. No control, action or route changed.
- The other Show & sort sheets come along through the frame: they lose the tracked caps, and their rows have no ⓘ, so they keep their lines.
- Guards: new `app/_components/a-row-in-a-pop-up-explains-once.test.ts` (rules 1–3, rendered; the per-guest row is rule 3's named exception). Updated `the-filter-sheet-only-filters.test.ts`. `lib/the-pax-row-greys-never-hides.test.ts` keeps the 13 Nov rule and now also fails if the topic is gated on having a per-head service.

SPEC IMPACT: None. The 13 Nov "grey it out, never hide it" ruling stands for Show & sort and the guest card (controller review on #8883).
