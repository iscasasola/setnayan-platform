## 2026-12-27 · fix(papic): turning face tagging off erases every selfie, and says so while it is not finished

- One request gives at most 1,000 rows. The list of selfies is now read to its end, both when the couple turns face tagging off and in the clean-up after an event's Papic closes.
- The couple's press works for a short while. If any are left, the card and the line after the press say that selfies are still being erased, and the clean-up goes on with the rest by itself. That line goes away when a fresh count finds none.
- If the couple turns it on again before everything is erased, the rest is erased first.
- The number left is counted by the server, so the line does not depend on what the viewer may read.
- No migration, no new setting. Tags already made stay, as before.
