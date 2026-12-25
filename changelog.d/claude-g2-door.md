## 2026-12-25 · fix(day): the door says when a ticket was already used, and "Message everyone" opens Announce

At the check-in desk, a ticket that had already been used read "Valid ticket" in green a second time. It now reads
"Already arrived at 12:12 PM", also when another phone at the door checked the guest in first.

A code that is refused now takes the guest before it off the screen, so nobody presses that guest's button by mistake.
A code taken away and shown again is read again, so "check again when the signal is back" works. On a phone, the answer
scrolls into view under the camera.

A coordinator's "Message everyone" link opened the Schedule with no way to announce in sight, because Announce moved into
Schedule settings. The link now opens it.

With few photos the venue screen's mosaic filled the left columns and left the rest of the screen empty. It now stands in
the middle until it fills.

Guard: `lib/the-wall-stands-in-the-middle.test.ts` (new); `lib/the-door-knows-a-used-ticket.test.ts`.

SPEC IMPACT: None.
