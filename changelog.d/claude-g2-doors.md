## 2026-12-25 · fix(guests): a locked list stops asking, and the invite page says what its link opens

Guest walk on a phone, 25 Dec 2026.

- **A locked guest list asked for a reply it could not take.** A guest who had not answered still read "Please reply below, your ticket is ready once you do", and the cover still said "Confirm attendance". They now read "Replies are closed. The guest list is final." with one button to their invitation, where their ticket is. Late replies were already refused; that did not change.
- **On a locked list the form's button says "Save my details"**, not "Send my reply". Meal, notes and contact can still be saved.
- **"Invite your guests" described a link most events do not have.** On "Only my list" (the default) the shared link opens the event page, and a guest who gave their name was never asked for it. The page now says to send each guest their own link, and offers the group-chat message only when anyone may ask to join.

Guard: `app/[slug]/invite/a-locked-list-asks-for-nothing.test.ts` (new); `lib/the-reply-waits-for-the-invitation.test.ts` re-aimed.

SPEC IMPACT: None.
