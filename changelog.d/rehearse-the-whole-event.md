## 2026-12-28 · test(rehearsal): one whole event walked from both sides, on any day of its life

Owner, 28 Dec 2026: "we should have a way to be able to test all different parts of an event, on how suppliers and clients interact to the dashboard rather than just waiting for the date" · "Build both" · "exclusively for the purpose of being able to test all the features of our app". Nothing here ships in the app: a guard fails if app code or a migration names it.

- **The day jump** (`tests/rehearsal/day-jump.sql`): moves one test event, with everything dated on it, to Planning, Invitation, the week before, The Day, the morning after or a month after. Every gap between two dates is kept. It runs only on the rehearsal's own machine or a staging copy; production is refused.
- **One whole event** (`tests/rehearsal/whole-event.spec.ts`): a couple, a photographer, a coordinator and a guest take one wedding from the first question to the review. After each act the other side's screen is opened to see it.
- **The control sweep on any day**: `release-rehearsal` takes `event_day`.
- **The rehearsal now runs with the live site's switches** (`flags.env`, and `WEBSITE_PHASES_ENABLED`). Before, it had one of them, so it walked an app without the booking ask or the supplier's client page.

Fixed on the way: in Schedule settings, "Running late — shift the day" (and every other row that opens its own sheet) closed the settings and opened nothing; the row now runs first.

SPEC IMPACT: DECISION_LOG row (testing only; no product change).
