## 2026-12-24 · fix(event-hub): the guest's page stops asking for a reply it already has

A 360 px walk of the invitation and the reply, on a local copy with invented guests.

- The card **"Your invitation · RSVP for the event"** stood under "You're coming ✓", and under "Replies are closed" and "Replies open on …", where it led to a page with no form. It is drawn only for a guest who still owes a reply. The Event Hub Maker still shows the block.
- A mobile number that is **too short** ("0917") was answered with "Please add your mobile number". It now says a mobile number has at least 7 digits, and that the reply is not saved yet. An empty box keeps its own sentence.
- The host's notice says a guest **updated** their mobile number when there was one before, as it already did for email.
- Four reserved seats on a phone cut "not named yet" to "not na…". The words take two lines. The reply card was recorded again for it (one class on one span).
- 🔒 `app/[slug]/_components/the-reply-card-stops-asking.test.ts`

SPEC IMPACT: None.
