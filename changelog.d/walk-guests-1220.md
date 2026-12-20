## 2026-12-20 · fix(guests): the guest walk, the day after — replies close, the seat pass stops saying "See you soon."

The guest-facing walk of 20 Dec 2026 (owner, 19 Dec: "start the post-wedding walkthrough first"; 20 Dec: "keep going… you do not ask decisions from me"), with the owner's two rulings of the day.

- **G1 · The seat pass after the day.** "See you soon." is hidden once The Day has closed, 06:00 the morning after the last day at the venue (owner 20 Dec 2026: "hide it"). Both seat pages: `app/[slug]/seat/page.tsx` and `app/[slug]/find-seat` (`SeatFrame` takes `dayOver`). Before and on the day nothing changes. New `theDayIsOverAt` in `lib/event-clock.ts`.
- **G2 · The pin stands, and the page can still be edited.** A pre-day "Pick what shows" pin is kept after the day (owner 20 Dec 2026: "we need to be able to edit"); nothing releases it. The After page (`finished-event-summary.tsx`) now always draws two doors under "Your page": "Edit your page" (the Maker) and the shipped "Pick what shows". Before, the pick was offered only while a pre-day pin was held, and the Maker only inside the "Planning tools" fold. PR #9140's notice ("Guests still see your Invitation.") is unchanged.
- **G3 · Replies are closed after the day.** `replyWindow` (`lib/reply-window.ts`) answers `closed` with the new reason `after_the_day` once the day is over, whatever the pin and whatever "Now" says. A pinned Invitation used to keep taking "I'm coming" the morning after. The reply door says "Replies have closed." and every writer refuses with it ("Your reply was not sent. Replies have closed."), because they all ask the window. The cover's line follows the same sentence (`lib/cover-rsvp.ts`). The couple's own edits on the Guest list never ask this window.
- **G4 · The guest's landing after the day.** "How to use it" ("Show this at the door.") is not drawn once the day has closed. The ticket stays.
- **New guard:** `lib/the-guest-walk-is-fixed.test.ts`.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None. Owner rulings of 20 Dec 2026 ("hide it" · "we need to be able to edit") and the lead's delegated ruling that replies close after the day.
