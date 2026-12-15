## 2026-12-15 · fix(problems): a crash, a thrown request and a recorder's own note read as plain lines

QA walk of the admin area, 15 Dec 2026. Admin › App performance › Problems draws one plain line per issue (`lib/telemetry/problem-line.ts`). Three shapes of row did not read plainly on the list:

- **A crash** printed the recorder's shorthand. `uncaught /dashboard/[eventId]/seating` read "uncaught /dashboard/…/seating on the seating plan — the page crashed", and an error boundary's row read "dashboard error screen button on the seating plan — the page crashed". A crash line now names the page: "The seating plan (/dashboard/…/seating) — the page crashed", or "— crashed to its error screen" when an error boundary recorded it.
- **A thrown request** printed `render /[slug]/invite`, `route /api/…` or `action@/dashboard/…` as written. They now read "Opening the guest invitation (/…/invite)", "A background request (/api/…)" and "An action on the guest list (/dashboard/…/guests)".
- **"… button" on a thing nobody pressed.** Every row with a label got the word "button": "File upload button — upload stopped moving", "Checkout would overcharge the displayed price button — failed". Only the kinds a press produces (`BUTTON_FAIL`, `BUTTON_TIMEOUT`, `ACTION_RETURNED_ERROR`, `DEAD_TAP`, `RAGE_TAP`) name a button now.

A named page keeps its address in the crash and thrown-request lines, so two rows the list keeps apart (`mergeSameProblem` keys on the action) never read as one sentence. Display only: no stored row, detector, count or merge rule changes.

Guard: `lib/telemetry/a-problem-line-names-no-button-that-was-not-pressed.test.ts` (4 of its 5 tests fail on main).

SPEC IMPACT: None.
