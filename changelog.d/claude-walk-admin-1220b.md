## 2026-12-20 · fix(walk): admin walkthrough, round 2 — Manila days and clock on three admin screens, the code step's <h1>

Round 2 of the 20 Dec admin walk: the admin labs (Money, the shell, People, the supplier slice, Catalogue, Articles) drawn with `next dev` and Playwright at 390 × 844 and 1440 × 900 with the browser set to Los Angeles time, plus a read of every admin date formatter.

- **Admin › Operations' milestone countdown counts Manila days.** It zeroed the hours of the server's UTC clock, which is still yesterday until 8 a.m. in Manila, so every morning it said one day too many. "1 days to milestone" now reads "1 day".
- **A discount code's "Effective until / from" opens on Manila's clock.** The form says "Philippine local time" and saving reads it as Manila, but the boxes were filled in the browser's zone, and the first paint is drawn on the UTC server. Saving an edit without touching the dates moved the code's end eight hours earlier. The dates now open on Manila's wall clock, so an untouched save keeps the same moment. Nothing about what a code discounts changed.
- **Studio › Social queue's "birthdays this week" starts on Manila's today**, not the server's.
- **/login and /login/code: the two-step code card's title is the page's one `<h1>`** (and "Lost your phone?" too). In the pop-up over a page it stays an `<h2>`.
- New pure helpers in `lib/manila-clock.ts`: `manilaDaysUntil` and `manilaDatetimeLocal`.
- **Guard:** `app/admin/the-dec-20-admin-render-fixes-hold.test.ts`. `app/login/the-code-step-is-honest.test.ts` reads the new prop.
- No migration. No new server action. No price, fee, payment rule, payout or legal text touched.

SPEC IMPACT: None. The screens' words stay the same, except "1 day" for "1 days".
