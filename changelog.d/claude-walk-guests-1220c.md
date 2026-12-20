## 2026-12-20 · fix(guests): the guest walk, round 3 — the request page, Find your seat, Me's ticket, the plus-one's door and /everyone, after the day

Round 3 of the guest-facing walk (owner, 19 Dec: "start the post-wedding walkthrough first"; 20 Dec: "keep going… you do not ask decisions from me"): what round 2 (#9157) left, and the doors it did not open — `/welcome`, `/everyone`, `/pabuya`, `/hub`, `/i`, `/claim`, `/u`, the story body. "After the day" is The Day's closing instant (06:00 the morning after the LAST day, at the venue — `theDayIsOverAt(theDayFor(event))`).

- **J1 · `/{slug}/request`, still pending after the day.** It read "Waiting for the couple to confirm you" for ever. Now: "Replies have closed." · "Your request wasn't answered before the event." No pending ticket to save, no "the moment you're in" promise; the way back stays. A declined request keeps its own words; an accepted one still opens the invitation.
- **J2 · Find your seat.** The "Show at the door" button — and the pass behind it, with its "Show this at the door" caption — is not drawn after the day (the seat pass's rule). The table, the map and the tablemates stay.
- **J3 · Me's ticket.** When the ticket picture cannot be drawn, "this code still works at the door" is not said after the day. The code stays.
- **J4 · The plus-one's door (`/{slug}/welcome`).** After the day no meal and no dietary note is asked or saved (replies have closed), and the Event Hub no longer holds a plus-one at this door for a meal already served. "You're invited" and "Scans once at the door." are not said; "is bringing you" reads "brought you". The name is still asked — photos are tagged with it. "This isn't me" is a 44 px press.
- **J5 · `/{slug}/everyone`.** After the day: "Everyone who was there" · "Also said yes" · "No one else said yes." · "The entourage wasn't shared." — never "Check back closer to the day." The tab title is "Everyone".
- **J6 · A public chapter (`/u/{person}/c/{chapter}`).** Its date is the day it was published in Manila; the server's UTC printed the day before for anything published between midnight and 08:00.
- **J7 · `/claim/{token}`.** A hand-over whose write was refused answered "This link isn't active." It now says "We couldn't check this link just now." with the link again.
- **J8 · The profile's chronicle (`/u/{person}`).** A chapter dated only by when it was posted now shows its Manila publish day; the UTC stamp dated a 07:30 post the day before (and a New Year's-morning post under the old year).
- **Walked, nothing to fix:** `/{slug}/hub` (a forwarding door only), `/i/{slug}` (the supplier invite door), the `/u` profile (a refused read draws no badge, never "0 events"), the story body (an unread number is "—"), `/{slug}/pabuya` (a refused read throws; gift wording left alone — money-adjacent).
- **New guard:** `lib/the-guest-walk-round-three-is-fixed.test.ts`.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None. Follows the owner rulings of 20 Dec 2026 ("hide it" · "we need to be able to edit") and the lead's ruling that replies close after the day.
