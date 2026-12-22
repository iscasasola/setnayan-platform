## 2026-12-22 · feat(shoe-maker): v2 · trace my foot from a photo

Owner, 22 Dec 2026: "keep building the next versions of the makers".

- **Trace from a photo:** the Size step's feet part has "Trace left foot from a photo" and "Trace right foot from a
  photo". The client stands one foot on a sheet of A4 paper and takes a photo from above. The phone finds the paper's
  four corners, straightens the sheet to its true 210 × 297 mm, finds the foot on it and reads its length (heel to
  longest toe) and width (across the ball).
- **Put right by hand:** the corners and the foot's four points show as handles a thumb can drag. When the paper or
  the foot is not found, the handles are placed for the client to move. Numbers that cannot be a foot are refused.
- **Private:** the photo is read on the phone and let go when the trace closes. It is never uploaded or stored; only
  the length and width go with the design.
- **An estimate:** traced feet are marked "traced" and read "est." on the design card ("est. traced from a photo") and
  on the shop's build sheet. They are not kept for a next pair (typing a number makes the feet measured again). The
  three order-blocking warnings are unchanged: a single traced foot still blocks until the other foot has a length.

SPEC IMPACT: None (a new way into the existing feet; no new data kept; kept feet stay on the account-deletion list).
