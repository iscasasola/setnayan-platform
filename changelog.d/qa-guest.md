## 2026-12-15 · fix(guest): "Try again" on Find your seat no longer re-asks the same name; Next stops at the Mobile box

QA walk of everything a guest touches, three days before the first wedding (`cale-ice`, 18 Dec). The real components were bundled with fixtures and driven in a browser at 390×844 touch and 1280×800 mouse: the seat finder's name search, the reply card (all at once and one question at a time), the Papic camera through a recorded snippet, the guest 3D room. Two faults found and fixed.

- **Find your seat · "Try again" asked the same name a second time.** After "No table for that name yet", pressing "Try again" sent the lookup again and "hmm" came straight back. The field was never handed back, and each press spent one of the guest's tries (the lookup allows about ten a minute per phone). Cause: "Try again" and "Find my table" were the two arms of one ternary, so React kept one button node and turned it into the submit button while the press was still being answered; the browser then submitted the form. The two arms now carry their own `key`s (`find-seat/_components/name-search.tsx`). Guard: `find-seat/try-again-hands-the-field-back.test.ts`.
- **Reply card, one question at a time · Next let a yes go by with no usable mobile number.** Save then refused on the last screen ("Please add your mobile number…") with the Mobile box five screens back and out of sight. It happened for a number too short to count ("abc", "0917"), and for an empty box whenever the card arrived by an in-app move (the inline script that sets `required` does not run then). Next now asks what Save asks (`mobileStopsNext`, `lib/mobile-number.ts`) while the box is on the screen, says so at the box, and the line stays until the number is one Save will take (`_components/rsvp-one-at-a-time.tsx`). Guard: `_components/next-asks-the-mobile-number.test.ts`.

Checked and left as they are: the seat rule opens at 00:00 Manila on the day (`guestsMaySeeSeats`, time-travelled); the camera records, enforces the 3-second floor and saves a snippet in the lab; the 328 guest-area tests pass.

SPEC IMPACT: none (two bug fixes; no rule, copy deck or schema changed. One new line of copy at the Mobile box: "A mobile number has at least 7 digits").

## 2026-12-15 · fix(seat pass): the pass's map lays a joined serpentine where the host's plan does

`/[slug]/seat` drew its map from the saved table positions, so a serpentine saved apart (its room changed size after it was laid) stood in pieces on the pass while "Your seat", the 3D room and the host's plan drew it welded (PR #9102). The pass now passes its rows through the same re-lay (`rejoinedGuestMapTables` → `relaidGuestMapTables`, `lib/your-seat-picture.server.ts`), in the room of the floor row's own size.

- Display only: `x_pos` / `y_pos` of the pieces that move. The set's id and turn are read in the server helper and never reach the page.
- It never throws: a refused read of the sets or the room leaves every table where it was saved, never "your seat didn't load". An event with no joined set pays one small read and nothing else.
- `silent-absence.test.ts`'s pin on the tables read is updated for the one line between (the two reads that can refuse are still inside the `try`). Guard: `lib/the-guests-room-rejoins-a-serpentine.test.ts`.

SPEC IMPACT: none (the seat pass follows the rule #9102 already set for the other guest maps).
