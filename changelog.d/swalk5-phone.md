## 2026-12-23 · fix(suppliers): a client's Details and Schedule open on a phone, and four phone cuts are gone

Supplier walk, leftovers. All measured in the labs at 360 px.

- **A link straight to a client's Details or Schedule (`?tab=…`) showed only the chat on a phone.** The page went on the screen before the client's own screen, so it sat under it. It now rises over the chat. This is the one shared shell, so the couple's supplier page is fixed too.
- On the client's Schedule, "My times · My moment" floated above an empty strip and covered the last lines, "Accept" on a host's ask among them. The row stands at the foot, and pages under a supplier glass row leave room for it.
- A client's name takes two lines on a small phone instead of "Reyes…".
- A new inquiry's three answers sit on one row on a phone, so more of "Their ask" shows above them.
- Today: "Get an alert for every new inquiry" takes a second line instead of being cut.
- Cake Maker setup: the Display tiers explanation is no longer cut.
- Guard: `app/_components/picked/a-landed-page-rises-over-the-chat.test.ts`.

SPEC IMPACT: None.
