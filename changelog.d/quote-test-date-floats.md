## 2026-12-06 · fix(ci): the coordinator money-mask DB test's event date floats with the clock

`tests/db/coordinators-post-private-lines-tell-their-reader-and-money-masks.db.test.ts` created its event on a
fixed `DATE '2026-12-12'` and a quote `valid_until = today + 7`. From 2026-12-06 (Manila) the quote landed after the
event and `VALID_UNTIL_AFTER_THE_EVENT` refused it, turning the DB replay shard red on EVERY PR. The event is now
today + 60 days. Test-only; 13/13 locally.

SPEC IMPACT: None

Also `tests/db/a-masked-coordinator-reads-no-amount-by-any-route.db.test.ts`: the same fixed `DATE '2026-12-12'` event
with a `today + 7` quote — the file the DB replay shard 4 actually names. Its event is now today + 60 days too.
