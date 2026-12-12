## 2026-12-12 · feat(sign-in): admins must use two-step sign-in (PR 2 of #8879, part a)

Owner, 8 Dec 2026, Q3: two-step sign-in is required for Setnayan admins, no opt-out. Plan: `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md` § 3.1, § 3.3, § 3.6 (branch `plan/auth-mfa-biometric-2026-12-08`).

- **Every admin page and every admin action asks for the second step**, inside the one admin gate (`lib/admin/require-admin.ts`: `requireAdmin`, `requireAdminAction`), so no page changes. It runs after the admin check, so a host or supplier page is never asked here.
  - A code entered (`aal2`) or a Face ID / passkey sign-in (Q4) → through.
  - An authenticator but no code yet → the code step (`/login/code?next=/admin`).
  - No authenticator yet → the set-up step, which leads to Profile › Sign-in & security.
  - A level that could not be read → the code step, which says "Couldn't check your sign-in". Never the admin page.
  - Actions redirect too (not throw): `requireAdminAction` is also called while a page renders, where a throw would be a crash page.
- **Only while two-step sign-in is ON** (`TWO_STEP_SIGN_IN_ENABLED`). With it off, nobody can set an authenticator up in the app, so requiring one would lock every admin out. **The owner sets theirs up before the flag goes on (Q3).**
- **Admins can't remove it:** Profile › Two-step sign-in shows "Admins keep two-step sign-in on." in place of Remove (`whoMayRemoveTwoStep`, the one place that decides). Profile now decides "admin" with THE admin predicate (`isAdminProfile`), the same one the gate uses.
- One pure helper in the one reader: `secondStepOwed` (`lib/auth/assurance.ts`), now used by `requireStrongSession*` and the admin gate alike.
- 🔒 `lib/admin/admin-needs-a-strong-session.test.ts` (with neutralisation cases).

**Not in this PR (part b):** the admin's Reset two-step sign-in in Admin › Accounts › person ⋯ (two admins for an admin target, the audit row, the email).

SPEC IMPACT: None. This is PLAN.md § 3.3's admin rows as approved (Q3); no new rule.
