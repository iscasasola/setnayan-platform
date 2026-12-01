## 2026-12-01 · feat(suppliers): the simpler event dashboard — Suppliers is booked + still needed, one list by date

The owner approved the simpler event dashboard on 1 Dec ("Approve it", DECISION_LOG "SIMPLER EVENT DASHBOARD DRAWING APPROVED", drawing `prototypes/event_dashboard_simpler_2026-12-01/` S1 · S2 · S3, brief § 3.3). This is the Suppliers tab only (`app/dashboard/[eventId]/vendors/`): the face and ⚙.

- **The face is Book.** With no `?tab=` the page opens on booked + still needed, in one list:
  - **Booked · N**: the shipped Booked rows, unchanged. They are sorted by the next date each supplier is owed something, with overdue first. Rows that ask for something with no date come next, then the settled ones. A tap still opens the shipped card in place.
  - **Still needed · n**: Build's own lines with nobody booked, over the same ring Find lists. Each line shows its book-by date and a **Find** button that opens that category in Find.
    - The date comes from the Planning Stage task that books that kind of supplier (`bookingTaskKeyForGroup`). It is read through the one list, `fetchPreparationAgenda`, so a date the host moved is the date shown.
    - With no task, or no date: "No date yet". If the read is refused: "Couldn't read the date". No date is ever invented.
  - When nothing is needed: "Everything is booked · N of N categories".
- **Find suppliers** is the face's one main button. It sits in the thumb row on a phone and in the pinned row from 1024. It opens the shipped Find, unchanged. Inside Find or Build, the pinned row is "‹ Suppliers" and the place's name.
- **Build is in ⚙.** The new top row "Plan and compare builds" shows the build's own tally. Tapping it opens the shipped Build and closes the sheet.
- **Show & sort (S3)**: Show is All · Booked · Still needed · Waiting for payment · Needs a chapter. Sort is By date · By category · By amount owed. Search by name sits in the face's thumb row.
- **Retired:** the Find · Build · Book step row and its badges (the 2026-10-30 / 2026-11-17 face). Inside each body the 2026-10-30 contract stands.
- **Old addresses still land:**
  - every `?tab=`;
  - `?open=`, `?inspect=`, `?board=1` and `?find=1` open Find;
  - `?part=` still forwards;
  - `?settings=1` opens ⚙.
- **Unchanged:** the "Which chapters will they serve?" sheet.
- **New:**
  - `lib/suppliers-face.ts` (pure, with the order, filter and words);
  - `_components/suppliers-face.tsx`;
  - `_components/find-suppliers-button.tsx`;
  - guard `lib/suppliers-face.test.ts` (sabotage seen red: a refused read drawn as "No date yet").
- **Re-aimed guards:** the step-row guards now hold the new row (`suppliers-one-dropdown`, `the-pinned-row-is-one-row`, `marketplace-masthead-and-layout`, `one-filled-main-button-per-screen`, `pillar-parts`, `suppliers-opens-fast`, `your-team-phone-first`, `find-is-organized-by-plan`, `the-build-count-moves-at-the-press`). `every-thumb-row-is-the-one-row` names the face's worded seat.
- **Scope:** no migration, no new server action, no money read or price.

SPEC IMPACT: None. It builds the APPROVED drawing (DECISION_LOG 2026-12-01 "SIMPLER EVENT DASHBOARD DRAWING APPROVED", answers ec4181db). It retires "2026-10-30 SUPPLIERS Find · Build · Booked face" by name, as that row already does.
