## 2026-12-25 · fix(supplier): a verified shop's settings save again

- A verified shop could not save some of its details (which jobs it takes, where it shows up): the save was turned down with a database message, while other saves went through. All of them save again.
- When a shop save is turned down, the screen says so in plain words and the reason goes to the logs.

Migration `20271398347242`: lets a signed-in session run one text-tidying function that an index on the shop's own row uses. It reads no data; who may read or write a shop is unchanged.

Guard: `tests/db/a-write-can-run-its-own-index.db.test.ts` (every index, check and default), `lib/shop-save-refused.test.ts`.

SPEC IMPACT: None.
