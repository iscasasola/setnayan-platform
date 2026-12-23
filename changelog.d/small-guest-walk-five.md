## 2026-12-24 · fix(event-hub, onboarding): five small things from the guest and sign-up walk

Found by walking the guest pages and the sign-up at phone size on invented data.

- **A refresh keeps your place.** Refreshing midway through a birthday (or any other type on `/onboarding/[type]`) kept the answers but went back to the first screen. The draft now also remembers the screen, by name, and returns to it, as the wedding flow does. An event started afresh from the grid or a Year row still begins at the first screen. Papic picks are still not kept, so a person who had some comes back to that screen.
- **"Find your seat" goes once the day has closed.** It led to "No table was set for you at this event." Closed is the app's one rule (`theDayClosed`: 06:00 the morning after the last day, at the venue, Manila when there is none), so it stays while the event is still running past midnight. A seated guest keeps "Your seat · Table 3"; the 3D room and the other rooms stay.
- **No "See you soon." for a guest who said no** — on the Event Hub's foot, the seat finder and the seat pass. The couple's own closing words are unchanged.
- **The onboarding calendar counts as Home does** (`daysToGoCount`): it said one day more for the same date. The wedding flow's date chip uses the same count.
- **Gallery lines say "event"**, through the mapping the live card already uses (`watchLiveOccasion`): the photo, wall, story and stream lines, and two photo captions. A funeral's "gathering" stays, and so do the recap's own headlines.
- **Five reserved seats on a 360 px phone** cut "not named yet" to "not na…"; the line may now take three lines.
- 🔒 `app/[slug]/_components/the-hub-after-the-day-and-after-a-no.test.ts` · `app/onboarding/a-refresh-keeps-your-place.test.ts`. Two page records re-recorded for the two worded changes above.

SPEC IMPACT: None.
