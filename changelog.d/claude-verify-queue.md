### Added — a supplier waiting on verification sees their ticket and place in line

- While the three papers wait, the supplier's Today row and Your details read "You're #4 in line. Checks take 1 hour to 1 week." ("You're next in line" at the front, "Setnayan is checking your papers now" once opened), with the ticket in small print beneath.
- Nothing new is stored. The ticket is the application's own reference. The place is `submitted_at`, which every Submit re-stamps, so sending again after a send-back restarts the place. The admin queue was already oldest-first.
- A count that cannot be read says so; it never reads as "you're next".
- The help answer on verification time is corrected too: the Google Meet step went on 14 Nov, and the papers are three, not four.

SPEC IMPACT: owner 2 Dec 2026 — the verification window is "1 hour to 1 week", shown with a ticket and the place in line; a resubmit restarts the place.
