## 2026-12-24 · fix(first-run): a new couple can see what they type, and see when a save fails

A 360 px walk of the nine first-run steps, on a local copy with an invented couple and a save told to fail.

- **Creating the event:** when the save failed, the message sat beside "Create my event" and pushed the button off the screen. The message now has its own row above it.
- **"In your words" (the last step):** the guide's card covered the form's own Year box. The card and its dim step aside when the first box is entered, and come back if the form is closed. The step still ends when the moment is kept.
- **"That did not save. Please try again."** landed below the fold of the sheet. The form now brings that line into view.
- **Our love story** said "27 days to the day" while Home said "26 days to go". It uses Home's count.
- **Other events, "When is it?"** said to leave the date blank if not sure, over a Continue that does not work while it is blank. It now points at "Not sure yet", which asks for likely months (owner 2026-11-17).
- 🔒 `app/_components/the-first-run-saves-in-sight.test.ts`, and `lib/days-to-go-is-one-calculation.test.ts`

SPEC IMPACT: None.
