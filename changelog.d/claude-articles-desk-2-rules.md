## 2026-12-23 · feat(admin): the Articles desk, part 2: Rules, and the post limit moves there

- Admin › Catalogue › Articles › **Rules** (owner 8 Dec 2026): how many posts one account may publish, and in every hour, day or week. It moved from Setup › Business, which no longer shows or saves it. The number itself did not change.
- The comment rules and the hold rules are shown read-only.
- While the limit is not set, "Posting is paused" stands on every desk view with a button to set it. Leaving the number empty pauses posting. A limit that can't be read can't be changed.
- Every change is kept in the Admin log with the old and new numbers.
- Guard: `lib/articles-desk.test.ts` (7).

SPEC IMPACT: None. Builds the approved drawing (DECISION_LOG 8 Dec 2026, "ADMIN ARTICLES DESK").
