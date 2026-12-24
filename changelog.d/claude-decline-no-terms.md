## 2026-12-24 · feat(event-hub): a guest who declines is not asked to tick the Terms

Owner, 24 Dec 2026: "remove the Terms tick for guests who decline".

- On the RSVP page, choosing "no" takes the Terms tick away. The Privacy Notice link stays, with nothing to tick.
- A guest who is coming, or who can't make only some parts, still ticks it. Changing back to yes asks again, unticked.
- Saving to an account still asks for the Terms. The save itself already let a decline through.
- Guard: `app/[slug]/_components/a-decline-is-not-asked-for-the-terms.test.ts`.

SPEC IMPACT: DECISION_LOG row for 2026-12-24.
