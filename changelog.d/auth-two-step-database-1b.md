## 2026-12-08 · feat(sign-in): two-step sign-in is held by the database too (PR 1b of #8879)

The database half of two-step sign-in. The app half is #8896, which keeps enrolment switched off until this is live.

- **`public.two_step_satisfied()`** (migration `20271381995053`):
  - STABLE and SECURITY DEFINER, with `search_path` pinned. It reads `auth.mfa_factors`.
  - TRUE when the session entered its code (`aal2`), signed in with a passkey, or the account has no verified code authenticator.
  - It is the SQL twin of `lib/auth/assurance-token.ts` (#8896).
- **One RESTRICTIVE policy, `two_step_required`**, FOR ALL TO authenticated, `USING / WITH CHECK ((SELECT public.two_step_satisfied()))`. This is Supabase's documented MFA pattern.
  - It goes on every `public` table with RLS on that `authenticated` can touch, and on `storage.objects`.
  - An `aal1` session of an account that has an authenticator now reads and writes nothing, through any route, until the code is entered.
  - Everyone else is exactly as before. Anon and the service role are untouched.
- A self-check in the migration refuses to commit if any such table lacks it.
- 🔒 `tests/db/two-step-sign-in-is-held-by-the-database.db.test.ts`: aal1 + an authenticator is denied; no authenticator is allowed; aal2 or a passkey is allowed. It is also a ratchet: a new table without the policy fails.
- The replay harness gains an `auth.mfa_factors` stub.

Not covered: SECURITY DEFINER functions (RPCs) run as their owner and skip RLS.

SPEC IMPACT: None. This is the database half of PLAN.md § 6 row 1 (#8879); no product decision changes.
