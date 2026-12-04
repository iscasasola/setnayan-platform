## 2026-11-29 · fix(usernames): a username is never made from "Someone" (G6b)

Walk 27 Nov: a live person's handle was "＠someone". `mint_user_username` made it from a display name that was only People's stand-in word (`ROSTER_UNNAMED` in `lib/no-name.ts`), which is not a name.

Migration `20271368021300_the_mint_refuses_the_stand_in_name` (owner GO on green):
- the mint refuses the stand-in, the same way it refuses an empty name. "Someone Santos" still mints `someonesantos`;
- a one-time re-mint moves a `someone` handle (and any numbered `someone2…` the mint made) to one made from the person's real name. The old word is logged in `slug_change_log`, so shared links forward to the new handle and the word stays out of the pool. The app shows the new username once. A person whose name is only the stand-in keeps the old address until they choose a handle.

New test `tests/db/the-mint-refuses-the-stand-in-name.db.test.ts` reads `ROSTER_UNNAMED` from the app, so the SQL and the TS cannot drift. Mutation-checked: dropping the guard turns all 3 tests red.

SPEC IMPACT: None. Owner ruling on the G6b list item; no product rule changes.
