## 2026-12-22 · fix: couple walk — the date pickers open on Manila's today; a contract's date and a stream's end say Manila's day

From the couple and guest walk (22 Dec 2026, local labs at 390 and 1440, the browser on another clock).

- **Wedding onboarding "When's the big day?" and the Suppliers fact sheet** (one `DateCalendar`): today was the phone's own midnight. A phone abroad could still pick a day Manila had already left, and the server's first paint (UTC) and a Manila phone disagreed on today between midnight and 8 AM. Today is now `manilaDayKey()`.
- **Set your date** (`date-selection`): "today" lived in a module constant, which on the server froze at the instance's first load (UTC). Now read when the picker opens, on Manila's clock. "N months to plan" counts from Manila's today too.
- **Contracts list** and **"Ended …" on a finished live stream**: drawn on the server with no zone, so they said the UTC day. Both now say Manila's day.
- **Guard:** `lib/the-couple-walk-pickers-open-on-manilas-day.test.ts`.
- No migration. No new server action. No money rule, price or legal text changed.

SPEC IMPACT: None. Fixes to shipped screens.
