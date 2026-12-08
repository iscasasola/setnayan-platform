## 2026-12-08 · fix(sign-in): what must land before the two-step flag (follow-ups 1 and 2 of #8900)

#8900 holds every table from a session that still owes its two-step code. A view that runs as its owner skips table policies, so it needs its own check.

- **`events_host` and `vendor_profiles_self`** (migration `20271382375281`) are granted to signed-in sessions only, and show columns the tables hide: the host's budget and birth data, and the shop's tax and owner-identity details.
  - Their row filter now also asks `(SELECT public.two_step_satisfied())`, so an owed session reads zero rows. Everyone else reads exactly what they read before.
  - They stay `security_invoker = false`. An invoker view would refuse every read, because signed-in sessions have no grant on the hidden columns.
  - Each block is copied verbatim from its latest migration, with one added line.
- The other four views #8900 listed are also open to anon: `vendor_completed_events` and the three public review and track-record stats. An owed session sees there only what a visitor sees, so they are unchanged.
- 🔒 `tests/db/private-definer-views-wait-for-the-code.db.test.ts`:
  - owed → 0 rows; aal2, a passkey, or no factor → rows as before; the service role → every row;
  - removing the line lets the owed session read again;
  - a ratchet: any future definer view open to signed-in sessions only must ask `two_step_satisfied()`.

- **`/auth/door` and `/auth/callback`** run before the code step, so with #8900 live their own reads come back empty:
  - the door read "no shop" and sent a supplier to the shop set-up;
  - the callback read no account type for a real account.
  - Both now read the verified user's own rows, filtered by that user's id, through `lib/auth/own-rows-reader.ts` (the server's key, falling back to the session's client when the key is missing).
  - 🔒 `lib/auth/a-sign-in-that-owes-its-code-lands-right.test.ts` runs both real routes against a session that answers nothing.

Depends on #8900 (it creates the helper), so it merges after #8900 and goes live with it, before `TWO_STEP_SIGN_IN_ENABLED` is ever turned on.

SPEC IMPACT: None. This lands a must-before-the-flag follow-up of PLAN.md § 6 row 1 (#8879); no product decision changes.
