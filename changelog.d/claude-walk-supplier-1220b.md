## 2026-12-20 · fix(supplier): the Event Hub's review tile reads the completion card's stage; Manila days and lost-signal presses on the shop page

Supplier-side walk, round 2 of 20 Dec 2026 (owner: "keep going… you do not ask decisions from me").

- **"Review the couple" no longer waits for ever.** The Event Hub tile (`/vendor-dashboard/on-the-day`) read only the stored columns, so past 7 days it still said "Awaiting couple · Waiting for them to confirm delivery". It now reads the same stage function as the client card (`supplierCompletionStage` → `supplierReviewTile`, `lib/supplier-completion-card.ts`): same words, one source. A hand-over the couple acknowledged still counts as confirmed. Nothing new is written.
- **A shown day is the Manila day.** Review dates, reply dates and the pinned review's month on the public shop page, the "Checked in at the door" day on the guest review form, the track-record month, the venue's matched-event month and the fee list's date were formatted on the server's UTC day — a review written before 8am Manila showed the day before. Display only; no stored date changes.
- **A press the signal dropped is said in place.** The waitlist join on the public shop page was a plain form (the error page took the screen), and the guest review form — sent from the venue — threw the same way. Both now say "Couldn't reach Setnayan — check your signal and try again." and keep what was typed.
- **Guard:** `lib/supplier-walk-round-2.test.ts`.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None. The 7-day confirm and the 30-day fallback are unchanged; only where they are read and said.
