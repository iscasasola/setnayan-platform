## 2026-12-09 · feat(sign-in): a supplier's payment options ask for the second step first (PR 3 of #8879)

- **The four payment-options actions ask for the second step first** (`app/vendor-dashboard/payment-options/actions.ts`: add, remove, set primary, show/hide). They call `requireStrongSessionAction`, the one reader in `lib/auth/assurance.ts`, right after finding the shop and before anything is read or written.
  - A session that has not entered its code goes to the code step (`/login/code`), then back to the screen the supplier pressed in: Your details › How clients pay you, or Customers ⚙ › Getting paid.
  - A supplier with no authenticator yet gets "Turn on two-step sign-in", then Profile › Sign-in & security. That is the plan's Q1: set it up first.
  - A level that could not be read goes to the code step too. Nothing fails open.
- **Only while two-step sign-in is ON** (`TWO_STEP_SIGN_IN_ENABLED`). With the flag off nobody can set it up, so nothing changes.
- **Never a raw database error, never a false "Saved".**
  - An RLS refusal (Postgres `42501`, M1's rule) says "Changing where clients pay you needs two-step sign-in", not the database's words.
  - An insert, update or delete that matched no row says "That payment option was not changed", not "removed" or "updated".
- **Held by** `app/vendor-dashboard/payment-options/money-needs-two-steps.test.ts`, which has a neutralisation case.
- **Goes live with M1 (#8900), with the flag ON before it or at the same time.**
- **Not in this PR** (plan § 6, PR 3):
  - the in-place "Confirm it's you" sheet (P7): the shipped code step page stands in for it;
  - the "Use Face ID" choice (PR 4);
  - the Settings and Today nudge row (P7n).

SPEC IMPACT: None. This is PR 3's action check from PLAN.md § 3.3 (@ 3e34aa1c18). The P7 sheet and the P7n nudge are not built yet.
