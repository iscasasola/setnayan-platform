## 2026-12-08 · feat(auth): two-step sign-in, opt-in for every account (PR 1 of the sign-in plan)

Owner approved Q1–Q8 on 8 Dec (DECISION_LOG "TWO-STEP SIGN-IN + FACE ID SIGN-IN"). This is PR 1 of
`build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md`: any account that signs in can turn on two-step sign-in
with an authenticator app. It belongs to the account, not the role, so one row covers a person as a host, a
supplier and an admin. Nothing is required of anyone yet; PRs 2 and 3 add the admin and supplier-money rules.
No migration.

- **The one reader of the sign-in level.** `lib/auth/assurance.ts` (`readAssurance`, `isStrongSession`,
  `requireStrongSession`, `requireStrongSessionAction`) is the only code that reads a session's `aal` / `amr`.
  It reads them from the token Supabase has just vouched for, takes the factor list from the same answer, and
  fails closed: a list it could not read is never "no factor" and never strong.
- **Profile › Sign-in & security.** A Two-step sign-in row: Turn on opens one sheet (open the authenticator app,
  type the key, or scan the QR; six code boxes; "Your other devices will sign out."). It then shows the backup
  codes once (Copy, Download, I saved them). When on, the row lists the authenticator (Remove) and the backup
  codes ("9 of 10 left", New codes). Both ask for a code first.
- **The code step.** After a password, Google, Apple, email-link, phone-app or desktop-app sign-in, an account
  with two-step on is asked for its code in the same sign-in card: in place over a page, or on `/login/code`
  (`routes.loginCode`). "Use a backup code" and "Lost your phone?" swap the card to the backup-code pane, with
  "Message Setnayan" opening the Talk to Setnayan form, prefilled.
- **Honest states.** A wrong code, too many tries, a failed read and a lost connection each have their own
  words, and none reads as success. A copy the browser refuses says so.
- **House pieces:**
  - The row is one `.sn-frame`.
  - Download wears `Share` and goes through `saveFileToDevice` (the phone's share sheet); a failed save says so.
  - Counts go through `formatCount`.
  - A refresh after a sheet waits for the sheet's own Back. Walked 8 Dec: without that, Next restored the old page over it.
- **Backup codes** use Supabase's recovery-code endpoints (`lib/auth/recovery-codes.ts`). When the hosted
  project has them switched off, the enrol sheet skips that step, and New codes says they are not on yet.
- **Guards:** `lib/auth/the-level-has-one-reader.test.ts`, `app/login/the-code-step-is-honest.test.ts`.
- **Kept off the first load.** The sign-in card loads the whole code step (`CodeStepCard`: heading, words, buttons and
  the browser Supabase client) with `next/dynamic`, because the card sits in every dashboard layout. The Maker's
  first-load budget caught it at 72.5KB over.
- **The sign-in panel loads when it opens** (owner's pick, 8 Dec). `sign-in-here.tsx` loads the panel with
  `next/dynamic` (`ssr: false`) instead of statically. The front-door shell draws every signed-in page, so the whole
  panel and sign-in card were in the Maker's first load for people already signed in. `seam-invariants.test.ts` now pins
  the lazy shape; its old "no async chunk" rule dated from a shared bundle with 0.2KB of headroom.
- **One redirect in the in-place sign-in.** `seam-invariants.test.ts` now allows exactly one: a right password that still
  owes its code goes to `/login/code`, after the refusal has returned. A wrong password still never leaves the page. It is
  listed in `STAY_NAVIGATION` with that reason.

SPEC IMPACT: The DECISION_LOG row for Q1–Q8 is already in the corpus (8 Dec). The `HOUSE_TEMPLATES.md` row for
the code step (T38) is drafted in `build-sessions/auth-mfa-biometric-2026-12-08/HOUSE_TEMPLATES-T38-draft.md`
for the controller to paste; this builder cannot write to the specs repo. One change from the drawing: P5
("Lost your phone?") is a pane inside the sign-in card, not a Sheet, because the shared Sheet draws under the
sign-in overlay.
