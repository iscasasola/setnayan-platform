## 2026-12-03 · fix(schedule): the simplest Schedule's follow-ups

This finishes the owner-approved drawing `prototypes/schedule_simplest_2026-12-03/` after #8704. The shipped code was improved in place; no route, `?query`, `#hash` or Ugat entry was lost.

- **Empty times read as empty fields.** An unset Ends reads "Not set" and a no-time chapter's pill reads "Set time", on a phone and a desktop alike, never the browser's raw "--:-- --". A desktop still sees and types in the real time box once a time exists, or while it is typed in.
- **The whole date.** Add a chapter shows "December 18, 2026" in full (the sheet's pills are the wide size).
- **Planning Stage, like Event Day.** On a desktop the next step opens beside the list, with its Date (a task's date moves here), Done (the one switch) and From (its own page). A press on a step opens it there; a phone still goes to the step's own page.
- **One dropdown.** Planning Stage's Everything · To do moved into the page's one dropdown, with the same figures. `filter=todo` still opens To do and is kept in the address. The Maker's Details keeps its own dropdown with the same choices.
- **View as.** On a desktop it is the labelled pill "👤 Everyone ▾" (the same control; a phone keeps the round icon).
- **No chapters yet.** An empty event says so, with one main Add a chapter and the shipped day templates as a dropdown. Suppliers read "No chapter yet", and the phone has one Add a chapter, not two.
- **Phone.** The next chapter a desktop opens by itself no longer puts its Edit · Add a moment row over the phone's day.

New guard: `app/dashboard/[eventId]/schedule/schedule-follow-ups.test.ts`.

SPEC IMPACT: None. The build matches the approved drawing `prototypes/schedule_simplest_2026-12-03/` (frames 1, 3, 6, 7 and 8); no schema, route or server-action change.
