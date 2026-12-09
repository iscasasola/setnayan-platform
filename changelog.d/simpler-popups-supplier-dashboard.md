## 2026-12-08 · fix(pop-ups): the supplier dashboard's pop-ups label in normal case, tell groups by space, and draw no unusable rows (PR 4 of 4)

The owner, 8 Dec: "start with this one. then the rest for users, event dashboard and supplier dashboard". This is the supplier dashboard part (`app/vendor-dashboard/…`). It is stacked on PR 3, which is stacked on PR 2 and PR 1 (#8883).

- **Labels that name a value become the one small normal-case label (`SHEET_LABEL`):**
  - A package's "As couples see it · live" and its options note.
  - A client's agenda (week, event day and "Your part of the day"; usually 4+ groups, so a heading).
  - The portfolio ⚙'s three headings (4 groups, so a heading), no longer the `.sn-eye` eyebrow.
  - A form's "Items · N".
  - The chat's Customer sheet: "Already locked" and the snapshot's keys.
  - The thread tools' group names.
  - The gift store's eyebrow and its history months.
  - The prints sheet's section heads and "Front" / "Back".
  - The event lines' facts.
  - Today's "Amount" and "How".
  - The service kind sheet's group names ("Matches what you typed", "Common for …"). They carry meaning, and the maker's field-parity guard reads every `name=` as a posted field.
- **Groups of 3 or fewer become a 24 px gap** (`SheetGroup`):
  - A plan review's "One length you know", "Doors" and "Fixed things".
  - A gown's "Photo" and "How it looks on the mannequin".
  - The swatch scan's "Swatches" and "Styles".
- **Marks drop the capitals:** the style library's "Tap to change", file types and "Slot N", and a collection tile's caption.
- **Rule 3, a row that can't be used isn't drawn until it can be.** A read that failed is still drawn and says so.
  - The prints sheet: "Line · None yet", and the seal, rating and badges switches the shop can't move. Also the badges piece with no badge to print.
  - Gifts: "Next event with us · Not set · can't be set here yet", and "Badge rewards" with none earned.
  - The portfolio ⚙: "Storage plans · Not on sale yet". `the-portfolio-is-all-media.test.ts` now holds that the row is absent; the "no storage price is typed" assertion is unchanged.
  - The cover menu: "See cover photo · No cover yet".
  - The shop wallet: the dead "Pack unavailable" button. Its status line stays.
- **`SHEET_LABEL` now lives in a plain module, `app/_components/sheet-label.ts`.** A server component (`event-lines.tsx`) reads the string there; a value imported from a `'use client'` module reaches the server as a reference. `sheet-groups.tsx` re-exports it, so there is one copy.
- Guard: `a-row-in-a-pop-up-explains-once.test.ts` tests 4 and 4b.

Left for the controller:
- The service maker (`canvas-maker.tsx`). It is a full page that is also drawn inside Today's "New service" sheet, and its rule-1 rows were not changed.
- The forms library and client forms lists. They are shared with the full Forms page.
- The thread tools' shut tiles. They are 🔒 locks that give a reason (house rule B7).

SPEC IMPACT: None. These are the controller's look rules from PR 1, applied to more pop-ups. Two earlier choices are superseded inside these sheets: the coordinator's 6 Nov "show the state honestly" row for "Next event with us", and the portfolio's "Not on sale yet" storage row.
