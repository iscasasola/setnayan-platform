## 2026-12-20 · fix(guests): the guest walk, round 2 — the 3D venue plate, the Hub's foot, Me's ticket and the join door, after the day

Round 2 of the guest-facing walk (owner, 19 Dec: "start the post-wedding walkthrough first"; 20 Dec: "keep going… you do not ask decisions from me"), on the doors round 1 (#9148) did not open: `/venue`, `app/live`, `app/join`, the Lost QR / sign-in door, the recap and story, the photo wall, the guest emails.

- **H1 · `/venue` with no room plan.** "Ask the welcome desk for your table." is said on the day(s) only. Once The Day has closed (06:00 the morning after the LAST day, at the venue — `theDayIsOverAt(theDayFor(event))`, the seat pass's rule) the plate says only "The hosts didn't post a room plan." The page's one event read now carries `event_end_date` and the venue's coordinates, so a several-day event keeps the line through its last evening.
- **H2 · The Event Hub's foot.** The default "See you soon." is not drawn after the day (the owner's "hide it" of 20 Dec, applied to the same words on the page's foot). The couple's own closing words stay, and the Maker's canvas always draws the line so it can still be edited. `ClosingLine` takes `dayOver`; the shell hands it to both sign-offs (plain footer, art kit).
- **H3 · Me's ticket.** "Show this at the door." is not drawn after the day (`GuestTicket` takes `dayOver`). The ticket, Save and the link stay.
- **H4 · The join door (`/join/{eventId}`, `/{slug}/invite`).** After the day the request form ("Will you be there?" … Send request) is not drawn: it took a whole form and only then answered "Replies have closed." One plate says it, with the way back to the page. Finding yourself on the list (name, last 4 digits) stays open. Not applied to a one-QR event, where nobody replies. Before the day the door and its "Replies are closed." wording are unchanged.
- **Walked, nothing to fix:** `app/live` (venue screens: failed reads are "Reconnecting…", never "disconnected"), `/{slug}/recap` (folds into the story), the photo wall (drawn on the day only; a closed wall and a lost signal say different things), guest reminder emails (off since 29 Sep — no email to guests).
- **New guard:** `lib/the-guest-walk-round-two-is-fixed.test.ts`.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None. Follows the owner rulings of 20 Dec 2026 ("hide it" · "we need to be able to edit") and the lead's ruling that replies close after the day.
