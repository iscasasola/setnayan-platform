## 2026-12-31 · fix(albums): a supplier's photo counts read to the end

- "Albums by event" counted a shop's shared photos from one read, which stops at about 1,000 rows, so a shop with more saw counts that were too low. It reads them all now, and says no number if it could not reach the end.
- The walk covers the close-out page before and after the day, and the supplier's track record and albums.

SPEC IMPACT: None
