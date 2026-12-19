## 2026-12-19 · fix(after the day): the post-wedding walk — six things a couple, a guest and a supplier met the day after

Owner, 19 Dec 2026, the day after the first real wedding: "start the post-wedding walkthrough first". A walk of the code and the live public page (read only) the day after found these.

- **The page was still the Invitation and nothing told the couple why.** A "Pick what shows" pin set before the day still wins after it (the ruling stands). The After page now says "Guests still see your Invitation." with the shipped Pick what shows button beside it (`pinHeldAfterTheDay`, `lib/lifecycle-stage.ts`; `finished-event-summary.tsx`). What guests see is not changed.
- **`/{slug}/recap` promised the story "after the day" a day after the day.** Once The Day has closed the line reads "The story of the day is not out yet." (`storyLaterWords`, `app/[slug]/_lib/story-later.ts`).
- **The After page's first row opened the page it was on.** "Open your page" now opens the public page in a new tab; an event with no address has no row. The photo count is said once (Memories).
- **"Leave each of them a review" when no review was open.** The Suppliers row now says a review opens once each supplier marks the job done.
- **A supplier marked the job done and the couple's list read "nothing — all set".** The row now reads "say you got everything, then review" and opens the review page's confirm step (`lib/your-team-rows.ts`, `vendors/page.tsx`).
- **Three "today"s were the server's UTC day.** The story's "what's next" dates (the guest page and the editor) and the guest-swap gate read Manila's day (`manilaTodayISO`).
- Tests: `lib/the-post-wedding-walk-is-fixed.test.ts` (new, 7), `lib/the-post-event-walk-is-fixed.test.ts` (re-aimed at the new line).
- No migration. No new server action. No email.

SPEC IMPACT: None
