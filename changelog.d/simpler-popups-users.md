## 2026-12-08 · fix(pop-ups): host and guest pop-ups separate groups by space, labels in normal case (PR 2 of 4)

The owner, 8 Dec: "start with this one. then the rest for users, event dashboard and supplier dashboard". This is the "users" part: the host's and guests' pop-ups outside the two dashboards. It is stacked on PR 1 (#8883).

- **One shared piece for a pop-up's groups.** `app/_components/sheet-groups.tsx` (`SheetGroups`, `SheetGroup`, `SHEET_LABEL`, `SHEET_HEADS_FROM`) is PR 1's Show & sort topic logic, moved out of `show-sort-sheet.tsx` so every sheet can use it. Show & sort now draws through it, with the same output.
- **Get directions:** "Open in" and "Or send it" become a 24 px gap, no longer tracked capitals. The sheet's own title row ("Get directions to") is unchanged; the sheet header belongs to #8833.
- **Memories › Tag photos:** "On these photos" and "Add someone" become a gap.
- **3D venue › booth card:** the booth type and "What they're serving" become small normal-case labels (`SHEET_LABEL`).
- **A supplier page's photos by service:** the tracked-caps "No photos yet" over "No event photos for … yet." becomes the one line.
- **People › a person's card:** "Together" and "What … is to you" become a gap, no longer a gold mono eyebrow. The now-unused `.eyebrow` style is removed from `people-screen.module.css` (it carried a hex fallback).
- **People › a person found on Setnayan:** "On Setnayan" becomes a small normal-case label.
- **People › a person's label ⓘ:** "How is … yours?" becomes a small normal-case label.
- Rule 1 (a sub-line plus an ⓘ): no host or guest pop-up outside the dashboards has a row with both. Rule 3 (unusable rows): none found here.
- Guard: `a-row-in-a-pop-up-explains-once.test.ts` test 2b holds each pop-up above.

SPEC IMPACT: None. These are the controller's look rules from PR 1, applied to more pop-ups.
