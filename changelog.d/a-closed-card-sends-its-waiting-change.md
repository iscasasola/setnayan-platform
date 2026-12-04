## 2026-12-04 · fix(guests): closing the guest card no longer loses the last change

The guest card autosaves 700 ms after the last change. On setnayan.com (walkthrough, 2026-12-04), ticking a guest's group and closing the card within that pause lost the change three times out of three: the unmount cleared the timer and posted nothing. Closing the card, or the page going away (`pagehide`), now sends a waiting change at once through the same save path, with its base and its Undo. A fired timer marks itself done, so nothing is sent twice. Held by `a-closed-card-sends-its-waiting-change.test.ts`.

SPEC IMPACT: None
