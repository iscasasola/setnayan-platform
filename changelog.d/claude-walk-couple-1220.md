## 2026-12-20 · fix(couple): the couple-side walk — a day and a time are Manila's, never the server's

Owner, 19 Dec 2026: "start the post-wedding walkthrough first"; 20 Dec: "yes keep going… you do not ask decisions from me." This round walked the couple / host side: event home, checklist, schedule, budget, guests, invitations and website, hosts, suppliers, messages, documents and paperwork, settings, create-event, put away. The read-failure, dead-link and form-throw checks came back clean (every dashboard link has a page or a redirect; the plain forms already stay in place). What the walk did meet was one family: the server runs on UTC, and these places still read its clock.

- **Times shown eight hours early.** "Last changed" on the event QR, a manpower offer's time, "cancelled by the supplier on…" on a contract, a queued Patiktok video and a finished photo delivery were drawn on the server with no time zone. They now say Manila's time.
- **Dates a day early until 8 AM.** Documents, referrals, the hero photo's "Uploaded", a supplier's working notes, the two "Connected" YouTube lines and a Samahan member's "Joined" name Manila's day.
- **Recent activity said "Today" for last night.** The day groups were cut at the server's midnight. They are cut at Manila's.
- **Suppliers lost a day after 8 PM.** The days-to-the-wedding count behind the plan's "start now / book by" lines was summed from a UTC instant. It now counts whole Manila days with the shared counter (`daysUntilEventDay`).
- **"Today" in four writes and pickers.** The suggested first payment's due date, a paper marked expired, and the earliest day offered when creating an event or changing its date were the UTC day (yesterday until 8 AM). All read `manilaTodayISO`.
- Guard: `lib/the-couple-walk-reads-manilas-day.test.ts` (new, 4).
- No migration. No new server action. No email. No money rule, price or legal text changed.

SPEC IMPACT: None
