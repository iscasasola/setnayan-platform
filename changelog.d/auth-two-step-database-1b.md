## 2026-12-08 · feat(sign-in): two-step sign-in is held by the database too (PR 1b of #8879)

The database half of two-step sign-in. The app half is #8896, which keeps enrolment switched off until this is live.

- **`public.two_step_satisfied()`** (migration `20271382775997`):
  - STABLE and SECURITY DEFINER, with `search_path` pinned. It reads `auth.mfa_factors`.
  - TRUE when the session entered its code (`aal2`), signed in with a passkey, or the account has no verified code authenticator.
  - It is the SQL twin of `lib/auth/assurance-token.ts` (#8896).
- **One RESTRICTIVE policy, `two_step_required`**, FOR ALL TO authenticated, `USING / WITH CHECK ((SELECT public.two_step_satisfied()))`. This is Supabase's documented MFA pattern.
  - It goes on **every** `public` table with RLS on, and on `storage.objects`. There is no privilege filter: tables reached only through column grants, such as `events` and `vendor_payment_cards`, are covered too.
  - An `aal1` session of an account that has an authenticator now reads and writes nothing, through any route, until the code is entered.
  - Everyone else is exactly as before. Anon and the service role are untouched.
- A self-check in the migration refuses to commit if any public RLS table lacks it.
- `storage.objects` gets the policy only where the deploying role may alter it. In prod its owner is `supabase_storage_admin`, so a refusal there is a WARNING, not an abort, and stored files stay a follow-up.
- The migration runs the helper once, so the deploy fails if the auth tables can't be read.
- `lock_timeout` is 5 s, so it fails fast under traffic instead of stalling.
- An `amr` that isn't an array has no methods, the same as the app's reader.
- 🔒 `tests/db/two-step-sign-in-is-held-by-the-database.db.test.ts`: aal1 + an authenticator is denied; no authenticator is allowed; aal2 or a passkey is allowed. It is also a ratchet: a new table without the policy fails.
- The replay harness gains an `auth.mfa_factors` stub.

- Re-allocated to `20271382775997` (content unchanged) so it runs after `papic_pending_records`, which main had sorted after it.
- 🔒 `tests/db/app-policies.ts`: the ONE helper the policy-shape tests read the catalog through. It leaves out exactly the restrictive `two_step_required` policy, so 25 tests keep asserting what they did about each table's own policies. Its own test proves the lock alone grants nothing, even at aal2.

Not covered: SECURITY DEFINER functions (RPCs) run as their owner and skip RLS.

SPEC IMPACT: None. This is the database half of PLAN.md § 6 row 1 (#8879); no product decision changes.
