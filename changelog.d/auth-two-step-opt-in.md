## 2026-12-08 · feat(sign-in): two-step sign-in, opt-in (PR 1 of the plan)

Owner, 8 Dec 2026: two-step sign-in for supplier shops and admin accounts, Q1–Q8 approved, drawing approved; it belongs to the ACCOUNT, not the role. Plan and drawing: platform PR #8879 (`build-sessions/auth-mfa-biometric-2026-12-08/`).

- **One reader of "how strong is this sign-in":** `lib/auth/assurance.ts` (`readAssurance` cached per request, `assuranceOf`, `isStrongSession` = `aal2` or a passkey sign-in, `owesCode`, `requireStrongSession`, `requireStrongSessionAction` + `NeedsSecondStep`). It fails closed: a failed read is never a pass and never "no authenticator". **Nothing calls the two `require…` gates yet** — PR 2 (admins) and PR 3 (supplier money settings) do.
- **Profile › Sign-in & security › Two-step sign-in** (every account's page): Off → Turn on → the enrol sheet (Open authenticator app · Copy key · the QR · six digits that send themselves · "Your other devices will sign out") → backup codes shown once → toast "Two-step sign-in is on." On → the authenticator with Remove, and Backup codes with New codes; Supabase asks for a code first when the session signed in with a password only. All on the browser Supabase client; **no new server action**.
- **The code step after a password sign-in:** the in-place card turns into "Enter your code"; a whole-page sign-in goes to the new `/login/code` (`routes.loginCode`, door from `app/login/actions.ts`), keeping `next`. A wrong code, too many tries and a failed check each say their own words. Lost your phone? → a backup code (only when the account has some) or Message Setnayan.
- **Backup codes** (`lib/auth/recovery-codes.ts`, REST, since supabase-js has no wrapper): when the project has them switched off the screen is skipped and nothing is faked.
- Who may turn it off lives in ONE place, `lib/auth/two-step-remove.ts` (`whoMayRemoveTwoStep`), which allows everyone in PR 1; PR 2 and PR 3 fill it.
- 🔒 `lib/auth/the-level-has-one-reader.test.ts` · `app/login/the-code-step-is-honest.test.ts`.

Not changed: Google, Apple and email-link sign-ins do not ask for the code yet (they land through `/auth/callback`, not in this PR's scope). Nobody is required to use two-step sign-in.

SPEC IMPACT: corpus `HOUSE_TEMPLATES.md` gains T38, the sign-in code step (PLAN.md § 10); the DECISION_LOG rows of 8 Dec (two-step sign-in, Q1–Q8) already record the rules.
