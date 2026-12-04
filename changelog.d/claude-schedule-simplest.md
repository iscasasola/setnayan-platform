## 2026-12-03 · fix(schedule): the Schedule in its simplest form

Owner, 3 Dec: *"schedule needs to be fixed in desktop and functionality. can you make it in its simplest form that follows all our plans?"* and *"adding a chapter does not allow me to pick a time as well"*. This follows the approved drawing `prototypes/schedule_simplest_2026-12-03/` and fixes the 16 faults on its Notes tab. The shipped code was improved in place.

- **Layout.** The pinned row is full width and sticks under the app bar (`--gs-top`). The 100rem cap is gone.
- **The chapter pane.** On a desktop, the middle pane opens the next chapter by itself (`nextChapterId`).
- **Chapters with no time.** They follow the filter and sit inside the day's list as a "Time not set" group, each with a one-press Set time.
- **One dropdown.** The views come first, then Show. The chip's ✕ is the one way to clear it. The open list dims the page (a new opt-in `dim` on PickMenu).
- **Add a chapter.** One sheet with What, Date, Starts, Ends (with the length) and Venue from the booked venues. On a desktop, `TimeRow` now shows the real time box.
- **Needs you.** A supplier with no chapter gets "Add to <usual chapter>", which applies at once and has Undo. It goes through the Booked assign (`saveWhere`).
- **Release ›** opens Release directly.
- **Counts.** The dropdown and the row now give the same chapter count.
- **Text.** "Venue TBA" is gone. Names are no longer cut off.

New guard: `app/dashboard/[eventId]/schedule/the-schedule-is-its-simplest-form.test.ts`.

SPEC IMPACT: Schedule layout and Add-a-chapter sheet follow the approved drawing `prototypes/schedule_simplest_2026-12-03/`; no schema, route or server-action change.
